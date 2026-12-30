(function (root) {
  'use strict';

  const app = root.NiceNCM;
  if (!app || app._together) return;

  const PREFS_KEY = 'NiceNCM.together.v1';
  const SHARE_BASE = 'https://st.music.163.com/listen-together/share/';
  const HEARTBEAT_MS = 20000;
  const WAITING_POLL_MS = 3000;
  const FALLBACK_POLL_MS = 4500;
  const DURATION_TICK_MS = 60000;
  const MAX_SYNC_TRACKS = 300;
  const MSG_TYPE = Object.freeze({
    PLAY_COMMAND: 20000,
    PLAYLIST: 20001,
    USER_JOIN_IN: 20002,
    END_LISTEN_TOGETHER: 20003,
    STATISTICS_CHANGE: 20010
  });

  const statusListeners = new Set();
  const winCall = (name, ...args) => app._native.callArgs('winhelper.' + name, args);

  let windowSession = null;
  let appearance = null;
  let boundPlayer = null;
  let boundMusic = null;
  let playerUnsub = null;
  let imUnsubEnter = null;
  let imUnsubMsg = null;
  let listenersBound = false;

  let myAccount = null;
  let roomStatus = 'alone'; // 'alone' | 'waiting' | 'togetherOwner' | 'together'
  let roomInfo = null;      // { roomId, chatRoomId, creatorId, roomUsers }
  let roomMembers = [];
  let partner = null;
  let invitingUser = null;
  let shareLink = '';
  let shareLinkRoomId = '';
  let shareLinkSongId = '';
  let imConnected = false;
  let roomEpoch = 0;
  let imEpoch = 0;
  let polling = false;

  let stats = {
    listenCount: 0,
    totalConnectionTime: 0,
    thisListenCount: 0,
    thisTotalConnectionTime: 0
  };

  let roomQueue = [];
  let roomQueueIds = [];
  let imMsgVersion = [];
  let clientSeq = 0;
  let lastServerSeq = 0;
  let recentPushes = [];
  let applyingRemote = 0;
  let suppressOutboundUntil = 0;
  let seekReportTimer = null;
  let heartbeatTimer = null;
  let pollTimer = null;
  let durationTimer = null;

  let lastObservedSongId = null;
  let lastObservedStatus = null;
  let lastObservedSeekVersion = 0;
  let lastObservedQueue = null;
  let lastNotice = null;
  let friendsCache = { status: 'idle', items: [], error: '' };
  let lastPublishedPlayback = null;

  function log(msg) {
    app.log?.('[Together] ' + msg);
  }

  function sendApi(path, data) {
    return app._transport.request(path, data || {});
  }

  function onlineId(value) {
    const str = String(value ?? '');
    return /^[1-9]\d*$/.test(str) ? str : null;
  }

  function safeAvatar(url, size = 128) {
    if (!url || typeof url !== 'string') return '';
    const clean = url.replace(/^http:\/\//i, 'https://');
    if (/[?&]param=/.test(clean)) return clean;
    return clean + (clean.includes('?') ? '&' : '?') + 'param=' + size + 'y' + size;
  }

  function normalizeUser(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const info = raw.userInfo && typeof raw.userInfo === 'object' ? raw.userInfo : raw;
    const userId = onlineId(info.userId ?? raw.userId ?? info.id ?? raw.id);
    if (!userId) return null;
    const nickname = String(info.nickname ?? raw.nickname ?? ('用户 ' + userId));
    const remarkName = String(info.remarkName ?? raw.remarkName ?? '');
    const gender = Number(info.gender ?? raw.gender ?? 0);
    return {
      userId,
      nickname,
      remarkName,
      displayName: remarkName || nickname,
      avatarUrl: safeAvatar(info.avatarUrl ?? raw.avatarUrl ?? ''),
      gender: gender === 1 || gender === 2 ? gender : 0,
      vipType: Number(info.vipType ?? raw.vipType ?? 0),
      lastListen: Boolean(raw.lastListen ?? info.lastListen),
      snsNickname: String(raw.snsNickname ?? '')
    };
  }

  function settings() {
    let data;
    try { data = JSON.parse(root.localStorage.getItem(PREFS_KEY)); } catch (_) {}
    return {
      pinned: data?.pinned !== false,
      compact: data?.compact === true,
      x: data?.x,
      y: data?.y
    };
  }

  function saveSettings(data) {
    try { root.localStorage.setItem(PREFS_KEY, JSON.stringify(data)); } catch (_) {}
  }

  function windowBounds(data, area, factor, inDuo = false) {
    const mini = Boolean(data.compact && inDuo);
    const width = Math.round((mini ? 344 : 360) * factor);
    const height = Math.round((mini ? 82 : 504) * factor);
    function clamp(value, start, end) {
      if (end < start) return Math.round(start);
      return Math.round(Math.max(start, Math.min(Number.isFinite(value) ? value : end - 28 * factor, end)));
    }
    return {
      width,
      height,
      topmost: data.pinned,
      x: clamp(data.x, area.x, area.x + area.width - width),
      y: clamp(data.y, area.y, area.y + area.height - height)
    };
  }

  async function placement(data, inDuo = false) {
    const factor = root.devicePixelRatio || 1;
    const info = await app._native.callArgs('os.getSystemInfo', ['monitor']).catch(() => null);
    const s = root.screen;
    const area = info?.workArea;
    return windowBounds(
      data,
      area && [area.x, area.y, area.width, area.height].every(Number.isFinite)
        ? area
        : {
          x: (s.availLeft || 0) * factor,
          y: (s.availTop || 0) * factor,
          width: s.availWidth * factor,
          height: s.availHeight * factor
        },
      factor,
      inDuo
    );
  }

  function emitNotice(text, tone = 'info') {
    if (!text) return;
    lastNotice = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 6), text: String(text), tone };
    publishWindowState(true);
  }

  function summaryState() {
    return {
      windowOpen: !!windowSession,
      status: roomStatus,
      inRoom: roomStatus !== 'alone',
      partner: partner ? { userId: partner.userId, displayName: partner.displayName, avatarUrl: partner.avatarUrl } : null
    };
  }

  function notifySubscribers() {
    const snap = summaryState();
    for (const fn of statusListeners) {
      try { fn(snap); } catch (error) { log(error.message); }
    }
  }

  function readPlaybackSnapshot() {
    if (!boundPlayer) {
      return { id: null, title: '', artist: '', cover: '', status: 'idle', current: 0, duration: 0, isLocal: false };
    }
    const st = boundPlayer.getState();
    const song = st.song;
    const pb = st.playback || {};
    const meta = song && app.sdk?.presentation?.songInfo ? app.sdk.presentation.songInfo(song, 192) : null;
    const isLocal = !!(song && app.sdk?.localMusic?.isLocal?.(song));
    const current = Number.isFinite(pb.current) ? Math.max(0, pb.current) : 0;
    const duration = Number.isFinite(pb.duration) && pb.duration > 0
      ? pb.duration
      : (song && Number(song.dt) > 0 ? Number(song.dt) / 1000 : 0);
    return {
      id: song ? String(song.id) : null,
      title: song?.name || '',
      artist: meta?.artistText || (Array.isArray(song?.ar) ? song.ar.map(a => a.name).join(' / ') : ''),
      cover: meta?.coverUrl || safeAvatar(song?.al?.picUrl || '', 192),
      status: pb.pendingStatus || pb.status || 'idle',
      current,
      duration,
      buffering: !!pb.buffering,
      isLocal,
      at: Date.now()
    };
  }

  function serializeTrack(song) {
    if (!song) return null;
    const meta = app.sdk?.presentation?.songInfo ? app.sdk.presentation.songInfo(song, 96) : null;
    return {
      id: String(song.id),
      name: song.name || ('歌曲 ' + song.id),
      artist: meta?.artistText || (Array.isArray(song.ar) ? song.ar.map(a => a.name).join(' / ') : ''),
      cover: meta?.coverUrl || safeAvatar(song.al?.picUrl || song.album?.picUrl || '', 96),
      duration: Math.round((Number(song.dt || song.duration) || 0) / 1000)
    };
  }

  function onlineTracks(queue) {
    const tracks = [];
    for (const song of queue || []) {
      if (!onlineId(song?.id)) continue;
      tracks.push(song);
      if (tracks.length === MAX_SYNC_TRACKS) break;
    }
    return tracks;
  }

  function queueSignature(queue) {
    return onlineTracks(queue).map(song => String(song.id)).join(',');
  }

  function buildWindowPayload(playback = readPlaybackSnapshot()) {
    const localQueue = boundPlayer?.getState().queue || [];
    const activeQueue = roomQueue.length ? roomQueue.slice(0, MAX_SYNC_TRACKS) : onlineTracks(localQueue);
    return {
      status: roomStatus,
      inRoom: roomStatus !== 'alone',
      imConnected,
      me: myAccount,
      partner,
      invitingUser,
      roomInfo: roomInfo ? {
        roomId: roomInfo.roomId,
        chatRoomId: roomInfo.chatRoomId,
        creatorId: roomInfo.creatorId
      } : null,
      shareLink,
      stats: { ...stats },
      playback,
      queue: activeQueue.map(serializeTrack).filter(Boolean),
      hasLocalQueue: roomQueue.length ? localQueue.some(song => onlineId(song?.id)) : activeQueue.length > 0,
      friends: friendsCache,
      notice: lastNotice
    };
  }

  function publishWindowState(force = false, seeked = false) {
    if (!windowSession?.ready) return;
    const pb = readPlaybackSnapshot(), last = lastPublishedPlayback;
    // A clock tick shouldn't serialize the queue and friend list, or cause
    // the popup to rebuild the button the user is currently pressing.
    if (!force && last && pb.id === last.id && pb.status === last.status && pb.buffering === last.buffering &&
        pb.title === last.title && pb.artist === last.artist && pb.cover === last.cover && pb.isLocal === last.isLocal) {
      if (!seeked && Math.floor(pb.current) === Math.floor(last.current) && pb.duration === last.duration) return;
      lastPublishedPlayback = pb;
      windowSession.bus.postMessage({ action: 'progress', id: pb.id, current: pb.current, duration: pb.duration });
      return;
    }
    lastPublishedPlayback = pb;
    windowSession.bus.postMessage({ action: 'state', state: buildWindowPayload(pb) });
  }

  function parseInviteInput(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;

    function extractFromUrl(candidate) {
      const tried = [candidate];
      try {
        const dec1 = decodeURIComponent(candidate);
        if (dec1 !== candidate) tried.push(dec1);
        const dec2 = decodeURIComponent(dec1);
        if (dec2 !== dec1) tried.push(dec2);
      } catch (_) {}
      for (const item of tried) {
        try {
          const url = new URL(item);
          const roomId = url.searchParams.get('roomId') || url.searchParams.get('roomid');
          const inviterId = url.searchParams.get('inviterId') || url.searchParams.get('inviterid') || url.searchParams.get('userid');
          const songId = url.searchParams.get('songId') || url.searchParams.get('songid') || '';
          if (roomId && inviterId && onlineId(inviterId)) {
            return { roomId: roomId.trim(), inviterId: onlineId(inviterId), songId: onlineId(songId) || '' };
          }
          const nested = url.searchParams.get('nativeUrl') || url.searchParams.get('url');
          if (nested) {
            const inner = extractFromUrl(nested);
            if (inner) return inner;
          }
        } catch (_) {}
        const rm = item.match(/[?&#]roomId=([^&#\s"']+)/i);
        const im = item.match(/[?&#]inviterId=([1-9]\d*)/i);
        const sm = item.match(/[?&#]songId=([1-9]\d*)/i);
        if (rm && im) {
          return { roomId: rm[1].trim(), inviterId: im[1], songId: sm ? sm[1] : '' };
        }
      }
      return null;
    }

    const urlMatches = text.match(/https?:\/\/[^\s"'<>)\]]+/gi) || [];
    for (const urlStr of urlMatches) {
      const cleaned = urlStr.replace(/[，。！？、；;.,!]+$/, '');
      const parsed = extractFromUrl(cleaned);
      if (parsed) return parsed;
    }

    const direct = extractFromUrl(text);
    if (direct) return direct;

    // Support direct "roomId inviterId" or "roomId=xxx inviterId=yyy"
    const kvRoom = text.match(/roomId\s*[:=]\s*([A-Za-z0-9_-]{6,})/i);
    const kvInviter = text.match(/inviterId\s*[:=]\s*([1-9]\d*)/i);
    if (kvRoom && kvInviter) {
      return { roomId: kvRoom[1], inviterId: kvInviter[1], songId: '' };
    }

    // Detect NetEase short link (e.g. 163cn.tv / music.163.com)
    for (const urlStr of urlMatches) {
      const cleaned = urlStr.replace(/[，。！？、；;.,!]+$/, '');
      try {
        const parsedUrl = new URL(cleaned);
        if (/(^|\.)(163cn\.tv|163\.com)$/i.test(parsedUrl.hostname)) {
          return { shortUrl: cleaned };
        }
      } catch (_) {
        if (/^https?:\/\/(?:[a-z0-9-]+\.)?(?:163cn\.tv|163\.com)(?:\/|$)/i.test(cleaned)) {
          return { shortUrl: cleaned };
        }
      }
    }
    return null;
  }

  async function tryResolveShortUrl(shortUrl) {
    const withTimeout = (promise, ms) => new Promise((resolve, reject) => {
      const timer = root.setTimeout(() => reject(new Error('timeout')), ms);
      Promise.resolve(promise).then(v => { root.clearTimeout(timer); resolve(v); }, e => { root.clearTimeout(timer); reject(e); });
    });
    // Try native network.fetch GET first, then browser fetch as fallback.
    try {
      const res = await withTimeout(app._native.call('network.fetch', {
        url: shortUrl,
        method: 'GET',
        headers: {},
        retryCount: 0,
        isDecrypt: false,
        isXeapi: false
      }), 8000);
      const haystacks = [
        res?.url,
        res?.redirectUrl,
        res?.headers?.location,
        res?.headers?.Location,
        typeof res?.blob === 'string' ? res.blob.slice(0, 8192) : ''
      ].filter(Boolean);
      for (const h of haystacks) {
        const parsed = parseInviteInput(h);
        if (parsed && parsed.roomId && parsed.inviterId) return parsed;
      }
    } catch (_) {}
    try {
      if (typeof root.fetch === 'function') {
        const controller = typeof root.AbortController === 'function' ? new root.AbortController() : null;
        const timer = controller ? root.setTimeout(() => controller.abort(), 8000) : null;
        try {
          const resp = await root.fetch(shortUrl, { redirect: 'follow', signal: controller?.signal });
          const fromUrl = parseInviteInput(resp.url || '');
          if (fromUrl && fromUrl.roomId && fromUrl.inviterId) return fromUrl;
          const text = await resp.text();
          const fromBody = parseInviteInput(text.slice(0, 8192));
          if (fromBody && fromBody.roomId && fromBody.inviterId) return fromBody;
        } finally {
          if (timer != null) root.clearTimeout(timer);
        }
      }
    } catch (_) {}
    return null;
  }

  async function ensureAccount() {
    const currentId = app._currentMusicAccountId?.();
    if (myAccount?.userId && (!currentId || String(currentId) === String(myAccount.userId))) return myAccount;
    const acc = await app.sdk.account.getCurrent();
    const user = normalizeUser(acc.profile || { userId: acc.userId, nickname: acc.account?.userName });
    if (!user) throw new Error('请先登录网易云音乐账号');
    if (myAccount?.userId && String(myAccount.userId) !== String(user.userId)) {
      friendsCache = { status: 'idle', items: [], error: '' };
    }
    myAccount = user;
    return myAccount;
  }

  async function loadMutualFollows(force = false) {
    if (!force && friendsCache.status === 'loaded' && friendsCache.items.length) {
      publishWindowState(true);
      return friendsCache.items;
    }
    friendsCache = { status: 'loading', items: friendsCache.items, error: '' };
    publishWindowState(true);
    try {
      await ensureAccount();
      const res = await sendApi('/api/listen/together/mutual/follows/get', {});
      const list = Array.isArray(res?.data?.result) ? res.data.result : [];
      const items = list.map(normalizeUser).filter(Boolean);
      // Put "上次一起听" friends at the top while keeping original order inside each group.
      items.sort((a, b) => Number(b.lastListen) - Number(a.lastListen));
      friendsCache = { status: 'loaded', items, error: '' };
      publishWindowState(true);
      return items;
    } catch (error) {
      const msg = error?.code === 'LOGIN_REQUIRED'
        ? '请先登录网易云音乐账号'
        : (error?.apiMessage || '获取互关好友失败，可直接通过邀请链接一起听');
      friendsCache = { status: 'error', items: [], error: msg };
      publishWindowState(true);
      return [];
    }
  }

  function clearRoomTimers() {
    if (heartbeatTimer) { root.clearTimeout(heartbeatTimer); heartbeatTimer = null; }
    if (pollTimer) { root.clearInterval(pollTimer); pollTimer = null; }
    if (durationTimer) { root.clearInterval(durationTimer); durationTimer = null; }
    if (seekReportTimer) { root.clearTimeout(seekReportTimer); seekReportTimer = null; }
  }

  function resolvePartnerFromUsers(users, myUid) {
    const normalized = (Array.isArray(users) ? users : []).map(normalizeUser).filter(Boolean);
    roomMembers = normalized;
    return normalized.find(u => u.userId !== String(myUid)) || null;
  }

  async function refreshRelationStats() {
    if (!roomInfo?.roomId || !myAccount?.userId || !partner?.userId) return;
    try {
      const res = await sendApi('/api/listen/together/relation/statistics/get/v2', {
        roomId: roomInfo.roomId,
        roomUserIds: JSON.stringify([Number(myAccount.userId), Number(partner.userId)])
      });
      const data = res?.data;
      if (data && typeof data === 'object') {
        stats.listenCount = Number(data.listenCount ?? data.totalListenCount ?? stats.listenCount) || 0;
        stats.totalConnectionTime = Number(data.totalConnectionTime ?? data.totalTime ?? stats.totalConnectionTime) || 0;
        publishWindowState(true);
      }
    } catch (error) {
      log('relation stats failed: ' + error.message);
    }
  }

  function currentPlayModeString() {
    if (!boundPlayer) return 'ORDER_LOOP';
    const st = boundPlayer.getState();
    if (st.repeatOne) return 'SINGLE_LOOP';
    if (st.shuffle) return 'RANDOM';
    return 'ORDER_LOOP';
  }

  function nextMsgVersion() {
    const uid = Number(myAccount?.userId || 0);
    if (!uid) return imMsgVersion.slice();
    const list = imMsgVersion.map(v => ({ ...v }));
    const existing = list.find(v => Number(v.userId) === uid);
    if (existing) existing.version = (Number(existing.version) || 0) + 1;
    else list.push({ userId: uid, version: 1, outerId: null });
    imMsgVersion = list;
    return list;
  }

  function buildOnlineIdsFromPlayer() {
    if (!boundPlayer) return [];
    const st = boundPlayer.getState();
    const seen = new Set();
    const ids = [];
    const pushIfValid = song => {
      const sid = onlineId(song?.id);
      if (sid && !seen.has(sid) && ids.length < MAX_SYNC_TRACKS) {
        seen.add(sid);
        ids.push(sid);
      }
    };
    if (st.song) pushIfValid(st.song);
    for (const item of st.queue || []) {
      pushIfValid(item);
      if (ids.length === MAX_SYNC_TRACKS) break;
    }
    return ids;
  }

  function shuffledCopy(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  async function reportPlaylist(commandType = 'REPLACE', customIds = null) {
    if (!roomInfo?.roomId || roomStatus === 'alone') return false;
    const displayList = Array.isArray(customIds) && customIds.length
      ? customIds.map(onlineId).filter(Boolean).slice(0, MAX_SYNC_TRACKS)
      : buildOnlineIdsFromPlayer();
    if (!displayList.length) return false;
    const randomList = shuffledCopy(displayList);
    const pb = readPlaybackSnapshot();
    const anchorSongId = onlineId(pb.id) || '';
    const param = {
      commandType,
      version: nextMsgVersion(),
      playMode: currentPlayModeString(),
      anchorSongId: commandType === 'ADD' ? anchorSongId : '',
      anchorPosition: commandType === 'ADD' ? displayList.indexOf(anchorSongId) : -1,
      displayList,
      randomList
    };
    roomQueueIds = displayList;
    if (boundPlayer) {
      const map = new Map();
      const st = boundPlayer.getState();
      if (st.song) map.set(String(st.song.id), st.song);
      for (const s of st.queue || []) map.set(String(s.id), s);
      const localMapped = displayList.map(id => map.get(id)).filter(Boolean);
      if (localMapped.length === displayList.length) roomQueue = localMapped;
    }
    const epoch = roomEpoch;
    try {
      await sendApi('/api/listen/together/sync/list/command/report', {
        roomId: roomInfo.roomId,
        playlistParam: JSON.stringify(param)
      });
      if (epoch === roomEpoch) publishWindowState(true);
      return true;
    } catch (error) {
      if (epoch === roomEpoch && Number(error?.code) === 488) {
        await handleRoomInvalid(error.apiMessage);
      } else {
        log('reportPlaylist error: ' + error.message);
      }
      return false;
    }
  }

  async function reportPlayCommand({ commandType, formerSongId, targetSongId, playStatus, progressMs }) {
    if (!roomInfo?.roomId || roomStatus === 'alone') return;
    const target = onlineId(targetSongId);
    if (!target) return;
    const former = onlineId(formerSongId) || target;
    const status = playStatus === 'PLAY' ? 'PLAY' : 'PAUSE';
    const progress = Math.max(0, Math.round(Number(progressMs) || 0));
    const type = former === target && progress === 0 && commandType === 'PROGRESS' ? 'GOTO' : commandType;
    clientSeq += 1;
    const commandInfo = {
      commandType: type,
      progress,
      playStatus: status,
      formerSongId: former,
      targetSongId: target,
      clientSeq
    };
    const now = Date.now();
    recentPushes = recentPushes.filter(item => now - item.at < 8000);
    recentPushes.push({ ...commandInfo, at: now });
    try {
      await sendApi('/api/listen/together/play/command/report', {
        roomId: roomInfo.roomId,
        commandInfo: JSON.stringify(commandInfo)
      });
    } catch (error) {
      if (Number(error?.code) === 488) {
        await handleRoomInvalid(error.apiMessage);
      } else {
        log('reportPlayCommand error: ' + error.message);
      }
    }
  }

  async function fetchTracksInChunks(ids) {
    const valid = ids.map(onlineId).filter(Boolean).slice(0, MAX_SYNC_TRACKS);
    if (!valid.length) return [];
    const byId = new Map();
    if (boundPlayer) {
      const st = boundPlayer.getState();
      if (st.song && onlineId(st.song.id)) byId.set(String(st.song.id), st.song);
      for (const s of st.queue || []) if (onlineId(s?.id)) byId.set(String(s.id), s);
    }
    for (const s of roomQueue) if (onlineId(s?.id)) byId.set(String(s.id), s);

    const missing = valid.filter(id => !byId.has(id));
    for (let i = 0; i < missing.length; i += 200) {
      const slice = missing.slice(i, i + 200);
      try {
        const fetched = await app.sdk.songs.getMany(slice);
        for (const s of fetched || []) {
          if (onlineId(s?.id)) byId.set(String(s.id), s);
        }
      } catch (error) {
        log('fetchTracks chunk failed: ' + error.message);
      }
    }
    return valid.map(id => byId.get(id)).filter(Boolean);
  }

  async function pullSyncPlaylist({ syncToPlayer = false } = {}) {
    if (!roomInfo?.roomId || roomStatus === 'alone') return [];
    try {
      const res = await sendApi('/api/listen/together/sync/playlist/get', {
        roomId: roomInfo.roomId
      });
      const pl = res?.data?.playlist || res?.data || {};
      const rawDisplay = Array.isArray(pl.displayList?.result)
        ? pl.displayList.result
        : (Array.isArray(pl.displayList) ? pl.displayList : []);
      if (Array.isArray(pl.version) && pl.version.length) {
        imMsgVersion = pl.version.map(v => ({ ...v }));
      }
      const ids = rawDisplay.map(onlineId).filter(Boolean);
      if (!ids.length) return roomQueue;
      roomQueueIds = ids;
      const tracks = await fetchTracksInChunks(ids);
      roomQueue = tracks;
      if (syncToPlayer && boundPlayer && tracks.length) {
        const currentSong = boundPlayer.getState().song;
        const currentId = onlineId(currentSong?.id);
        if (!currentId || !ids.includes(currentId)) {
          await applyRemoteTrackPlay(tracks[0], tracks, 0, false);
        }
      }
      publishWindowState(true);
      return tracks;
    } catch (error) {
      if (Number(error?.code) === 488) {
        await handleRoomInvalid(error.apiMessage);
      } else {
        log('pullSyncPlaylist failed: ' + error.message);
      }
      return roomQueue;
    }
  }

  async function playTrack(track, opts) {
    const active = app.sdk?.player?.getActiveSession?.();
    if (active && typeof active.play === 'function') {
      return active.play(track, opts);
    }
    if (boundMusic && typeof boundMusic.play === 'function') {
      return boundMusic.play(track, opts);
    }
    if (boundPlayer && typeof boundPlayer.play === 'function') {
      return boundPlayer.play(track, opts);
    }
    throw new Error('播放器尚未就绪，无法切歌');
  }

  async function applyRemoteTrackPlay(track, queue, positionSec, shouldPlay) {
    if (!boundPlayer || !track) return;
    applyingRemote += 1;
    suppressOutboundUntil = Date.now() + 2000;
    try {
      const opts = { startPosition: Math.max(0, Number(positionSec) || 0) };
      if (Array.isArray(queue) && queue.length) {
        opts.queue = queue;
        opts.source = 'listen-together';
      }
      await playTrack(track, opts);
      lastObservedSongId = String(track.id);
      lastObservedQueue = boundPlayer.getState().queue;
      if (!shouldPlay) {
        const st = boundPlayer.getState().playback;
        if (st?.status === 'playing' || st?.pendingStatus === 'playing') {
          await app.sdk.playback.pause().catch(() => {});
        }
        lastObservedStatus = 'paused';
      } else {
        lastObservedStatus = 'playing';
      }
    } catch (error) {
      log('applyRemoteTrackPlay failed: ' + error.message);
    } finally {
      applyingRemote = Math.max(0, applyingRemote - 1);
      suppressOutboundUntil = Date.now() + 1200;
      publishWindowState(true);
    }
  }

  async function applyRemotePlayCommand(cmd) {
    if (!cmd || !boundPlayer) return;
    const seq = Number(cmd.serverSeq) || 0;
    if (seq && seq <= lastServerSeq) return;
    const targetId = onlineId(cmd.targetSongId);
    if (!targetId) return;

    // Ignore our own echoed command.
    const now = Date.now();
    recentPushes = recentPushes.filter(item => now - item.at < 8000);
    if (recentPushes.some(p =>
      Number(p.clientSeq) === Number(cmd.clientSeq) &&
      p.commandType === cmd.commandType &&
      p.targetSongId === targetId &&
      Math.abs(Number(p.progress) - Number(cmd.progress)) < 500
    )) {
      if (seq) lastServerSeq = seq;
      return;
    }
    if (seq) lastServerSeq = seq;

    const targetSec = Math.max(0, (Number(cmd.progress) || 0) / 1000);
    const wantPlay = cmd.playStatus === 'PLAY' || cmd.commandType === 'PLAY';
    const currentState = boundPlayer.getState();
    const currentId = onlineId(currentState.song?.id);

    applyingRemote += 1;
    suppressOutboundUntil = Date.now() + 1800;
    try {
      if (currentId !== targetId) {
        let track = roomQueue.find(s => String(s.id) === targetId)
          || (currentState.queue || []).find(s => String(s.id) === targetId);
        if (!track) {
          const fetched = await fetchTracksInChunks([targetId]);
          track = fetched[0];
        }
        if (track) {
          stats.thisListenCount += 1;
          await applyRemoteTrackPlay(track, roomQueue.length ? roomQueue : null, targetSec, wantPlay);
          emitNotice((partner?.displayName || '好友') + ' 切换了歌曲：' + track.name);
        }
        return;
      }

      const pb = currentState.playback || {};
      const status = pb.pendingStatus || pb.status;
      if (cmd.commandType === 'PAUSE' || cmd.playStatus === 'PAUSE') {
        if (currentState.loading || status === 'loading') await boundPlayer.stop?.().catch(() => {});
        else if (status === 'playing') await (boundPlayer.pause?.() || app.sdk.playback.pause()).catch(() => {});
        lastObservedStatus = 'paused';
      } else if (cmd.commandType === 'PLAY' || cmd.playStatus === 'PLAY') {
        if (status === 'paused' || status === 'idle' || status === 'ended') {
          await boundPlayer.toggle().catch(() => {});
        }
        lastObservedStatus = 'playing';
      }
      if (Number.isFinite(targetSec) && Math.abs((pb.current || 0) - targetSec) > 1.8) {
        await boundPlayer.seek(targetSec).catch(() => {});
        lastObservedSeekVersion = boundPlayer.getState().playback?.seekVersion || lastObservedSeekVersion;
      }
    } finally {
      applyingRemote = Math.max(0, applyingRemote - 1);
      suppressOutboundUntil = Date.now() + 1000;
      publishWindowState(true);
    }
  }

  function ensureImListeners() {
    if (imUnsubEnter || imUnsubMsg) return;
    try {
      imUnsubEnter = app._native.subscribe('im.onEnter', event => {
        if (Number(event?.code) === 200) {
          if (roomStatus === 'alone' || !roomInfo?.chatRoomId || imEpoch !== roomEpoch) return;
          if (event?.chat_roomid && String(event.chat_roomid) !== String(roomInfo.chatRoomId)) return;
          imConnected = true;
          log('YunxinIM entered chatroom');
          publishWindowState(true);
        } else {
          log('YunxinIM enter failed: ' + JSON.stringify(event || {}));
        }
      });
      imUnsubMsg = app._native.subscribe('im.onChatRoomMsg', event => {
        handleChatRoomMsg(event);
      });
    } catch (error) {
      log('IM subscribe unavailable, using polling fallback: ' + error.message);
    }
  }

  async function loginIm(chatRoomId) {
    imConnected = false;
    imEpoch = roomEpoch;
    if (!chatRoomId) return;
    ensureImListeners();
    try {
      await app._native.call('im.enter', { chat_roomid: String(chatRoomId) });
    } catch (error) {
      log('im.enter failed: ' + error.message);
    }
  }

  function leaveIm() {
    imConnected = false;
    imEpoch = 0;
    try { app._native.callArgs('im.leave', []).catch(() => {}); } catch (_) {}
  }

  async function onPartnerJoined(joinedUser) {
    const normalized = normalizeUser(joinedUser);
    if (normalized && (!myAccount || normalized.userId !== myAccount.userId)) {
      partner = normalized;
    }
    invitingUser = null;
    if (roomStatus === 'waiting') {
      roomStatus = 'togetherOwner';
      stats.thisListenCount = onlineId(readPlaybackSnapshot().id) ? 1 : 0;
      stats.thisTotalConnectionTime = 0;
      startRoomTimers();
      notifySubscribers();
      emitNotice((partner?.displayName || '好友') + ' 加入了「一起听」', 'success');
      // As host, push our current playlist and playback position to sync immediately.
      await reportPlaylist('REPLACE');
      const pb = readPlaybackSnapshot();
      if (onlineId(pb.id)) {
        await reportPlayCommand({
          commandType: pb.status === 'playing' ? 'PLAY' : 'PAUSE',
          formerSongId: pb.id,
          targetSongId: pb.id,
          playStatus: pb.status === 'playing' ? 'PLAY' : 'PAUSE',
          progressMs: Math.round(pb.current * 1000)
        });
      }
      await refreshRelationStats();
      publishWindowState(true);
    }
  }

  function handleChatRoomMsg(event) {
    if (roomStatus === 'alone' || !roomInfo?.roomId) return;
    scheduleHeartbeat();
    let outer = event;
    if (typeof event?.msg === 'string') {
      try { outer = JSON.parse(event.msg); } catch (_) { return; }
    } else if (event?.msg && typeof event.msg === 'object') {
      outer = event.msg;
    }
    const payload = outer?.content && typeof outer.content === 'object' ? outer.content : outer;
    const type = Number(payload?.type);
    const content = payload?.content;
    if (!type) return;

    if (type === MSG_TYPE.USER_JOIN_IN) {
      onPartnerJoined(content).catch(err => log(err.message));
      return;
    }
    if (type === MSG_TYPE.END_LISTEN_TOGETHER) {
      handleRoomInvalid((partner?.displayName || '好友') + ' 已结束一起听').catch(() => {});
      return;
    }
    if (type === MSG_TYPE.PLAY_COMMAND && (roomStatus === 'together' || roomStatus === 'togetherOwner')) {
      applyRemotePlayCommand(content).catch(err => log(err.message));
      return;
    }
    if (type === MSG_TYPE.PLAYLIST && (roomStatus === 'together' || roomStatus === 'togetherOwner')) {
      pullSyncPlaylist({ syncToPlayer: false }).catch(err => log(err.message));
      return;
    }
    if (type === MSG_TYPE.STATISTICS_CHANGE) {
      refreshRelationStats().catch(() => {});
    }
  }

  function scheduleHeartbeat() {
    if (heartbeatTimer) root.clearTimeout(heartbeatTimer);
    if (roomStatus === 'alone' || !roomInfo?.roomId) return;
    const epoch = roomEpoch;
    const targetRoomId = roomInfo.roomId;
    heartbeatTimer = root.setTimeout(async () => {
      heartbeatTimer = null;
      if (epoch !== roomEpoch || roomStatus === 'alone' || roomInfo?.roomId !== targetRoomId) return;
      const pb = readPlaybackSnapshot();
      const songId = onlineId(pb.id) || roomQueueIds[0];
      if (!songId) {
        scheduleHeartbeat();
        return;
      }
      try {
        const res = await sendApi('/api/listen/together/heartbeat', {
          roomId: targetRoomId,
          songId,
          playStatus: pb.status === 'playing' ? 'PLAY' : 'PAUSE',
          progress: Math.max(1, Math.round(pb.current * 1000))
        });
        if (epoch !== roomEpoch) return;
        if (res?.data?.result === false) {
          await handleRoomInvalid('一起听房间已失效');
          return;
        }
        scheduleHeartbeat();
      } catch (error) {
        if (epoch !== roomEpoch) return;
        if (Number(error?.code) === 488) {
          await handleRoomInvalid(error.apiMessage || '一起听已失效，可重新邀请好友');
          return;
        }
        log('heartbeat error: ' + error.message);
        scheduleHeartbeat();
      }
    }, HEARTBEAT_MS);
  }

  function startRoomTimers() {
    clearRoomTimers();
    if (roomStatus === 'alone' || !roomInfo?.roomId) return;
    scheduleHeartbeat();

    const epoch = roomEpoch;
    const pollInterval = roomStatus === 'waiting' ? WAITING_POLL_MS : FALLBACK_POLL_MS;
    pollTimer = root.setInterval(async () => {
      if (polling || epoch !== roomEpoch || roomStatus === 'alone' || !roomInfo?.roomId) return;
      if (roomStatus !== 'waiting' && imConnected) return;
      polling = true;
      try {
        const res = await sendApi('/api/listen/together/status/get', {});
        if (epoch !== roomEpoch) return;
        const data = res?.data;
        if (!data?.inRoom || !data?.roomInfo?.roomId) {
          await handleRoomInvalid('一起听房间已结束');
          return;
        }
        const foundPartner = resolvePartnerFromUsers(data.roomInfo.roomUsers, myAccount?.userId);
        if (roomStatus === 'waiting' && foundPartner) {
          await onPartnerJoined(foundPartner);
        } else if ((roomStatus === 'together' || roomStatus === 'togetherOwner') && !imConnected) {
          if (!foundPartner && Array.isArray(data.roomInfo.roomUsers) && data.roomInfo.roomUsers.length <= 1) {
            await handleRoomInvalid('好友已离开一起听');
            return;
          }
          await pullSyncPlaylist({ syncToPlayer: false });
        }
      } catch (error) {
        log('status poll error: ' + error.message);
      } finally {
        polling = false;
      }
    }, pollInterval);

    if (roomStatus === 'together' || roomStatus === 'togetherOwner') {
      durationTimer = root.setInterval(() => {
        if (epoch === roomEpoch && (roomStatus === 'together' || roomStatus === 'togetherOwner')) {
          stats.thisTotalConnectionTime += 60;
          publishWindowState(true);
        }
      }, DURATION_TICK_MS);
    }
  }

  function resetRoomLocalState() {
    roomEpoch += 1;
    clearRoomTimers();
    leaveIm();
    roomStatus = 'alone';
    roomInfo = null;
    roomMembers = [];
    partner = null;
    invitingUser = null;
    shareLink = '';
    shareLinkRoomId = '';
    shareLinkSongId = '';
    roomQueue = [];
    roomQueueIds = [];
    imMsgVersion = [];
    lastServerSeq = 0;
    recentPushes = [];
    stats = { listenCount: 0, totalConnectionTime: 0, thisListenCount: 0, thisTotalConnectionTime: 0 };
    notifySubscribers();
    publishWindowState(true);
  }

  async function handleRoomInvalid(message) {
    if (roomStatus === 'alone') return;
    resetRoomLocalState();
    emitNotice(message || '一起听已结束', 'info');
  }

  async function generateShareLinkForCurrentRoom() {
    if (!roomInfo?.roomId) throw new Error('尚未创建一起听房间');
    const targetRoomId = roomInfo.roomId;
    const epoch = roomEpoch;
    const pb = readPlaybackSnapshot();
    const songId = onlineId(pb.id) || roomQueueIds[0] || '0';
    const inviterId = roomInfo.creatorId || myAccount?.userId || '';
    if (shareLink && shareLinkRoomId === targetRoomId && shareLinkSongId === songId) {
      return shareLink;
    }
    const longUrl = SHARE_BASE + '?songId=' + encodeURIComponent(songId) +
      '&roomId=' + encodeURIComponent(targetRoomId) +
      '&inviterId=' + encodeURIComponent(inviterId);
    let result = longUrl;
    try {
      const res = await sendApi('/api/middle/shorturl/generate', { url: longUrl });
      if (res?.data?.shortUrl) result = res.data.shortUrl;
    } catch (error) {
      log('shorturl fallback to long url: ' + error.message);
    }
    if (epoch !== roomEpoch || roomInfo?.roomId !== targetRoomId) return result;
    shareLink = result;
    shareLinkRoomId = targetRoomId;
    shareLinkSongId = songId;
    publishWindowState(true);
    return result;
  }

  async function enterRoomSession(info, nextStatus, { syncPlaylist = false } = {}) {
    await ensureAccount();
    roomEpoch += 1;
    roomInfo = {
      roomId: String(info.roomId),
      chatRoomId: String(info.chatRoomId || ''),
      creatorId: String(info.creatorId || myAccount.userId)
    };
    partner = resolvePartnerFromUsers(info.roomUsers, myAccount.userId);
    roomStatus = nextStatus;
    imMsgVersion = [{ userId: Number(myAccount.userId), version: 0, outerId: null }];
    lastServerSeq = 0;
    stats.thisListenCount = onlineId(readPlaybackSnapshot().id) ? 1 : 0;
    stats.thisTotalConnectionTime = 0;
    notifySubscribers();
    publishWindowState(true);

    await loginIm(roomInfo.chatRoomId);
    startRoomTimers();
    generateShareLinkForCurrentRoom().catch(() => {});
    if (roomStatus === 'together' || roomStatus === 'togetherOwner') {
      await refreshRelationStats();
      if (syncPlaylist) {
        await pullSyncPlaylist({ syncToPlayer: true });
      } else {
        await reportPlaylist('REPLACE');
      }
    }
    publishWindowState(true);
  }

  async function syncRemoteStatus() {
    try {
      const me = await ensureAccount();
      const res = await sendApi('/api/listen/together/status/get', {});
      const data = res?.data;
      if (!data?.inRoom || !data?.roomInfo?.roomId) {
        if (roomStatus !== 'alone') resetRoomLocalState();
        return null;
      }
      const info = data.roomInfo;
      if (roomInfo?.roomId === String(info.roomId) && roomStatus !== 'alone') {
        const foundPartner = resolvePartnerFromUsers(info.roomUsers, me.userId);
        if (roomStatus === 'waiting' && foundPartner) await onPartnerJoined(foundPartner);
        publishWindowState(true);
        return roomInfo;
      }
      const foundPartner = resolvePartnerFromUsers(info.roomUsers, me.userId);
      const isHost = String(info.creatorId) === String(me.userId);
      const nextStatus = foundPartner ? (isHost ? 'togetherOwner' : 'together') : 'waiting';
      await enterRoomSession(info, nextStatus, { syncPlaylist: !isHost && !!foundPartner });
      if (foundPartner) emitNotice('已恢复正在进行的一起听房间', 'success');
      return roomInfo;
    } catch (error) {
      log('syncRemoteStatus failed: ' + error.message);
      return null;
    }
  }

  async function createRoom({ replaceExisting = false } = {}) {
    const me = await ensureAccount();
    if (roomStatus !== 'alone' && roomInfo?.roomId && !replaceExisting) {
      return roomInfo;
    }
    const res = await sendApi('/api/listen/together/room/create', { refer: 'songplay_more' });
    const data = res?.data || {};
    if (data.type === 'NEW_ROOM' && data.roomInfo?.roomId) {
      await enterRoomSession(data.roomInfo, 'waiting');
      return roomInfo;
    }
    if (data.type === 'ALREADY_IN_ROOM' && data.roomInfo?.roomId) {
      const foundPartner = resolvePartnerFromUsers(data.roomInfo.roomUsers, me.userId);
      if (replaceExisting && data.roomInfo.roomId) {
        await sendApi('/api/listen/together/end/v2', {
          roomId: String(data.roomInfo.roomId),
          shareInfo: JSON.stringify({ thisListenCount: 1 })
        }).catch(() => {});
        const retry = await sendApi('/api/listen/together/room/create', { refer: 'songplay_more' });
        if (retry?.data?.roomInfo?.roomId) {
          await enterRoomSession(retry.data.roomInfo, 'waiting');
          return roomInfo;
        }
      }
      const isHost = String(data.roomInfo.creatorId) === String(me.userId);
      const nextStatus = foundPartner ? (isHost ? 'togetherOwner' : 'together') : 'waiting';
      await enterRoomSession(data.roomInfo, nextStatus, { syncPlaylist: !isHost && !!foundPartner });
      return roomInfo;
    }
    throw new Error(data.hintText || '创建一起听房间失败，请稍后重试');
  }

  async function inviteFriend(userId) {
    const uid = onlineId(userId);
    if (!uid) throw new Error('无效的好友 ID');
    const target = friendsCache.items.find(f => f.userId === uid) || { userId: uid, displayName: '好友' };
    if (roomStatus === 'alone' || !roomInfo?.roomId) {
      await createRoom();
    }
    if (!roomInfo?.roomId) throw new Error('房间尚未就绪，请重试');
    const targetRoomId = roomInfo.roomId;
    invitingUser = target;
    publishWindowState(true);
    try {
      await sendApi('/api/listen/together/invite/message/send', {
        roomId: targetRoomId,
        acceptorId: uid
      });
      emitNotice('已向 ' + target.displayName + ' 发送一起听邀请', 'success');
      return true;
    } catch (error) {
      if (Number(error?.code) === 488) {
        await handleRoomInvalid(error.apiMessage || '房间已失效，请重新发起邀请');
      } else {
        emitNotice(error?.apiMessage || '发送邀请失败，请稍后重试', 'error');
      }
      return false;
    }
  }

  async function copyShareLink() {
    if (roomStatus === 'alone' || !roomInfo?.roomId) {
      await createRoom();
    }
    const url = await generateShareLinkForCurrentRoom();
    emitNotice('已生成邀请链接并复制到剪贴板', 'success');
    return url;
  }

  async function joinByInput(input) {
    await ensureAccount();
    let parsed = parseInviteInput(input);
    if (!parsed) {
      throw new Error('未能识别邀请链接，请粘贴网易云「一起听」分享链接');
    }
    if (parsed.shortUrl) {
      const resolved = await tryResolveShortUrl(parsed.shortUrl);
      if (!resolved || !resolved.roomId || !resolved.inviterId) {
        throw new Error('短链接无法直接解析，请先在浏览器打开该链接，再复制跳转后的完整网址');
      }
      parsed = resolved;
    }
    if (roomInfo?.roomId === parsed.roomId && roomStatus !== 'alone') {
      emitNotice('你已经在当前一起听房间中', 'info');
      return roomInfo;
    }
    if (roomStatus !== 'alone' && roomInfo?.roomId) {
      await leaveRoom({ silent: true });
    }

    const check = await sendApi('/api/listen/together/room/check', { roomId: parsed.roomId }).catch(() => null);
    if (check?.data && check.data.joinable === false) {
      throw new Error(check.data.copywriting || '该一起听房间已失效或人数已满');
    }

    const res = await sendApi('/api/listen/together/play/invitation/accept', {
      refer: 'nicencm_link',
      roomId: parsed.roomId,
      inviterId: parsed.inviterId
    });
    const info = res?.data?.roomInfo || res?.data;
    if (!info?.roomId) {
      throw new Error(res?.message || '加入一起听房间失败');
    }
    await enterRoomSession(info, 'together', { syncPlaylist: true });
    emitNotice('已加入 ' + (partner?.displayName || '好友') + ' 的一起听房间', 'success');
    return roomInfo;
  }

  async function leaveRoom({ silent = false } = {}) {
    const activeRoomId = roomInfo?.roomId;
    const count = Math.max(1, Number(stats.thisListenCount) || 1);
    resetRoomLocalState();
    if (activeRoomId) {
      try {
        await sendApi('/api/listen/together/end/v2', {
          roomId: activeRoomId,
          shareInfo: JSON.stringify({ thisListenCount: count })
        });
      } catch (error) {
        log('end room error: ' + error.message);
      }
    }
    if (!silent) emitNotice('已结束一起听', 'info');
  }

  function handleLocalPlayerUpdate(snapshot) {
    if (!snapshot) return;
    const song = snapshot.song;
    const pb = snapshot.playback || {};
    const songId = song ? String(song.id) : null;
    const status = pb.pendingStatus || pb.status || 'idle';
    const seekVersion = Number(pb.seekVersion) || 0;
    const queueChanged = snapshot.queue !== lastObservedQueue;
    const seeked = seekVersion !== lastObservedSeekVersion;

    const inActiveRoom = roomStatus === 'together' || roomStatus === 'togetherOwner';
    const suppressed = applyingRemote > 0 || Date.now() < suppressOutboundUntil;

    if (seekReportTimer && (suppressed || songId !== lastObservedSongId || status !== lastObservedStatus)) {
      root.clearTimeout(seekReportTimer);
      seekReportTimer = null;
    }
    let effectiveStatus = status;
    if (inActiveRoom && !suppressed && onlineId(songId)) {
      if (songId !== lastObservedSongId) {
        const former = onlineId(lastObservedSongId) || songId;
        stats.thisListenCount += 1;
        // The player replaces the immutable array on edits. Compare the
        // shareable portion only when a new selection can require a sync.
        if (queueChanged && snapshot.source !== 'listen-together') {
          const signature = queueSignature(snapshot.queue);
          if (signature && signature !== queueSignature(lastObservedQueue)) reportPlaylist('REPLACE').catch(() => {});
        }
        const wantPlay = status === 'playing' || status === 'loading';
        reportPlayCommand({
          commandType: 'GOTO',
          formerSongId: former,
          targetSongId: songId,
          playStatus: wantPlay ? 'PLAY' : 'PAUSE',
          progressMs: Math.round((pb.current || 0) * 1000)
        }).catch(() => {});
        if (wantPlay) effectiveStatus = 'playing';
      } else if ((status === 'playing' || status === 'paused') && status !== lastObservedStatus) {
        reportPlayCommand({
          commandType: status === 'playing' ? 'PLAY' : 'PAUSE',
          formerSongId: songId,
          targetSongId: songId,
          playStatus: status === 'playing' ? 'PLAY' : 'PAUSE',
          progressMs: Math.round((pb.current || 0) * 1000)
        }).catch(() => {});
      } else if (seeked) {
        if (seekReportTimer) root.clearTimeout(seekReportTimer);
        const capturedSong = songId;
        const capturedStatus = status === 'playing' ? 'PLAY' : 'PAUSE';
        const capturedPos = Math.round((pb.current || 0) * 1000);
        seekReportTimer = root.setTimeout(() => {
          seekReportTimer = null;
          reportPlayCommand({
            commandType: 'PROGRESS',
            formerSongId: capturedSong,
            targetSongId: capturedSong,
            playStatus: capturedStatus,
            progressMs: capturedPos
          }).catch(() => {});
        }, 180);
      }
    }

    lastObservedSongId = songId;
    lastObservedStatus = effectiveStatus;
    lastObservedSeekVersion = seekVersion;
    lastObservedQueue = snapshot.queue;
    publishWindowState(queueChanged, seeked);
  }

  function closeWindow(error) {
    if (!windowSession) return;
    const old = windowSession;
    windowSession = null;
    lastPublishedPlayback = null;
    root.clearInterval(old.timer);
    try { old.bus.postMessage({ action: 'close' }); } catch (_) {}
    old.bus.close();
    notifySubscribers();
    if (error) {
      log(error.message);
      const tip = root.document.createElement('div');
      tip.style.cssText = 'position:fixed;bottom:110px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:12px 20px;border-radius:12px;background:#242528;color:white;font-size:14px';
      tip.textContent = '一起听窗口未能打开，请重试';
      root.document.body.appendChild(tip);
      root.setTimeout(() => tip.remove(), 3500);
    }
  }

  async function handleWindowAction(own, data) {
    const { action, value, requestId } = data || {};
    function reply(ok, payload) {
      if (windowSession !== own || !requestId) return;
      own.bus.postMessage({ action: 'reply', requestId, ok, ...(ok ? { data: payload } : { error: String(payload) }) });
    }
    try {
      if (action === 'closed') return closeWindow();
      if (action === 'failed') return closeWindow(new Error('Listen Together window failed'));
      if (action === 'hello') return own.bus.postMessage({ action: 'show', appearance });
      if (action === 'ready') {
        own.ready = true;
        publishWindowState(true);
        syncRemoteStatus().catch(() => {});
        loadMutualFollows(false).catch(() => {});
        return;
      }
      if (action === 'ping') return own.bus.postMessage({ action: 'pong' });
      if (action === 'main') return await app.sdk.window.activate();
      if (action === 'refreshFriends') {
        const items = await loadMutualFollows(true);
        return reply(true, items);
      }
      if (action === 'refreshStatus') {
        await syncRemoteStatus();
        return reply(true, summaryState());
      }
      if (action === 'createRoom') {
        const info = await createRoom({ replaceExisting: !!value?.replaceExisting });
        return reply(true, info);
      }
      if (action === 'inviteFriend') {
        const ok = await inviteFriend(value?.userId);
        return reply(true, { sent: ok });
      }
      if (action === 'copyLink') {
        const url = await copyShareLink();
        return reply(true, { url });
      }
      if (action === 'joinByLink') {
        const info = await joinByInput(value?.input || '');
        return reply(true, info);
      }
      if (action === 'leaveRoom') {
        await leaveRoom();
        return reply(true, { left: true });
      }
      if (action === 'refreshQueue') {
        const list = await pullSyncPlaylist({ syncToPlayer: false });
        return reply(true, { count: list.length });
      }
      if (action === 'syncMyQueue') {
        const ok = await reportPlaylist('REPLACE');
        if (!ok) {
          emitNotice('暂无可同步的在线播放列表，或房间已断开', 'error');
          return reply(false, '暂无可同步的在线播放列表');
        }
        emitNotice('已将当前播放列表同步到房间', 'success');
        return reply(true, { synced: true });
      }
      if (action === 'playQueueSong') {
        const sid = onlineId(value?.songId);
        if (!sid || !boundPlayer) return reply(false, '无法播放该歌曲');
        const list = roomQueue.length ? roomQueue : (boundPlayer.getState().queue || []).filter(s => onlineId(s?.id));
        let track = list.find(s => String(s.id) === sid);
        if (!track) {
          const fetched = await fetchTracksInChunks([sid]);
          track = fetched[0];
        }
        if (!track) return reply(false, '未找到歌曲信息');
        await playTrack(track, list.length ? { queue: list, source: 'listen-together' } : undefined);
        return reply(true, { songId: sid });
      }
      if (action === 'prev' && boundPlayer) return await boundPlayer.previous();
      if (action === 'next' && boundPlayer) return await boundPlayer.next();
      if (action === 'toggle' && boundPlayer) return await boundPlayer.toggle();
      if (action === 'seek' && boundPlayer && Number.isFinite(value) && value >= 0) {
        return await boundPlayer.seek(value);
      }
    } catch (error) {
      log(action + ' failed: ' + error.message);
      reply(false, error.apiMessage || error.message || '操作失败');
    }
  }

  async function toggle() {
    if (windowSession) return closeWindow();
    const token = Date.now() + '-' + Math.random().toString(36).slice(2);
    const bus = new root.BroadcastChannel('NiceNCM.together.' + token);
    const own = windowSession = { bus, started: Date.now(), seen: Date.now(), ready: false };
    notifySubscribers();
    bus.onmessage = ({ data }) => {
      if (windowSession !== own) return;
      own.seen = Date.now();
      handleWindowAction(own, data);
    };
    own.timer = root.setInterval(() => {
      if (windowSession === own && (own.ready ? Date.now() - own.seen > 30000 : Date.now() - own.started > 10000)) {
        closeWindow(own.ready ? null : new Error('Listen Together launch timeout'));
      }
    }, 2000);
    try {
      const inDuo = roomStatus === 'together' || roomStatus === 'togetherOwner';
      const rect = await placement(settings(), inDuo);
      if (windowSession !== own) return;
      await winCall(
        'launchWindow',
        'orpheus://orpheus/pub/app.html?nicencm-together=' + token,
        rect,
        {
          visible: false,
          resizable: false,
          taskbarButton: true,
          spec_window: true,
          bk_color: appearance?.scheme === 'light' ? '#ffffff' : '#18181b',
          corner_size: 16
        }
      );
    } catch (error) {
      if (windowSession === own) closeWindow(error);
    }
  }

  function setAppearance(scheme, accent) {
    if (appearance?.scheme === scheme && appearance?.accent === accent) return;
    appearance = { scheme, accent };
    windowSession?.bus.postMessage({ action: 'appearance', appearance });
  }

  function attachTheme(player, music) {
    if (playerUnsub) { playerUnsub(); playerUnsub = null; }
    boundPlayer = player || null;
    boundMusic = music || null;
    lastObservedQueue = null;
    lastPublishedPlayback = null;
    if (boundPlayer) {
      const st = boundPlayer.getState();
      lastObservedSongId = st.song ? String(st.song.id) : null;
      lastObservedStatus = st.playback?.status || 'idle';
      lastObservedSeekVersion = Number(st.playback?.seekVersion) || 0;
      lastObservedQueue = st.queue;
      playerUnsub = boundPlayer.subscribe(handleLocalPlayerUpdate);
    }
    if (!listenersBound) {
      listenersBound = true;
      root.addEventListener('pagehide', () => {
        closeWindow();
        clearRoomTimers();
        leaveIm();
      }, { once: true });
    }
  }

  app._together = {
    setAppearance,
    attachTheme,
    toggle,
    closeWindow: () => closeWindow(),
    settings,
    saveSettings,
    placement,
    call: winCall,
    parseInviteInput,
    leaveRoom,
    syncRemoteStatus,
    get active() { return !!windowSession; },
    get inRoom() { return roomStatus !== 'alone'; },
    get status() { return roomStatus; },
    subscribe(fn) {
      statusListeners.add(fn);
      fn(summaryState());
      return () => statusListeners.delete(fn);
    },
    _test: {
      normalizeUser,
      parseInviteInput,
      handleChatRoomMsg,
      applyRemotePlayCommand,
      getState: buildWindowPayload,
      reset: resetRoomLocalState
    }
  };
})(window);
