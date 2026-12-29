import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const projectRoot = fileURLToPath(new URL('..', import.meta.url));
const sdkSource = readFileSync(join(projectRoot, 'src/sdk/listen-together.js'), 'utf8');

function createHarness(apiHandler) {
  const storage = new Map();
  const channels = new Map();
  const nativeCalls = [];
  const nativeSubs = new Map();

  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
      this.closed = false;
      if (!channels.has(name)) channels.set(name, new Set());
      channels.get(name).add(this);
    }
    postMessage(data) {
      if (this.closed) return;
      const peers = channels.get(this.name);
      if (!peers) return;
      for (const peer of peers) {
        if (peer !== this && !peer.closed && typeof peer.onmessage === 'function') {
          peer.onmessage({ data: structuredClone(data) });
        }
      }
    }
    close() {
      this.closed = true;
      channels.get(this.name)?.delete(this);
    }
  }

  let playerState = {
    song: { id: 1001, name: '晴天', ar: [{ name: '周杰伦' }], al: { picUrl: 'http://p1.music.126.net/a.jpg' }, dt: 269000 },
    queue: [
      { id: 1001, name: '晴天', ar: [{ name: '周杰伦' }], al: { picUrl: 'http://p1.music.126.net/a.jpg' }, dt: 269000 },
      { id: 1002, name: '七里香', ar: [{ name: '周杰伦' }], al: { picUrl: 'http://p1.music.126.net/b.jpg' }, dt: 299000 }
    ],
    source: 'playlist',
    shuffle: false,
    repeatOne: false,
    playback: { status: 'playing', pendingStatus: null, current: 12.5, duration: 269, seekVersion: 0, buffering: false }
  };
  const playerListeners = new Set();
  const playerActions = [];

  const player = {
    getState: () => playerState,
    subscribe(fn) {
      playerListeners.add(fn);
      return () => playerListeners.delete(fn);
    },
    emit(next) {
      playerState = { ...playerState, ...next, playback: { ...playerState.playback, ...(next.playback || {}) } };
      for (const fn of playerListeners) fn(playerState);
    },
    async toggle() {
      playerActions.push({ type: 'toggle' });
      const nextStatus = playerState.playback.status === 'playing' ? 'paused' : 'playing';
      playerState = { ...playerState, playback: { ...playerState.playback, status: nextStatus } };
      for (const fn of playerListeners) fn(playerState);
    },
    async seek(sec) {
      playerActions.push({ type: 'seek', sec });
      playerState = {
        ...playerState,
        playback: { ...playerState.playback, current: sec, seekVersion: playerState.playback.seekVersion + 1 }
      };
      for (const fn of playerListeners) fn(playerState);
    },
    async previous() { playerActions.push({ type: 'prev' }); },
    async next() { playerActions.push({ type: 'next' }); }
  };

  // Match real session.view: play() lives on music view, NOT on view.player.
  const music = {
    async play(song, opts) {
      playerActions.push({ type: 'play', songId: String(song.id), opts });
      playerState = {
        ...playerState,
        song,
        queue: opts?.queue || playerState.queue,
        source: opts?.source || playerState.source,
        playback: { ...playerState.playback, status: 'playing', current: opts?.startPosition || 0 }
      };
      for (const fn of playerListeners) fn(playerState);
    }
  };

  const apiCalls = [];
  const NiceNCM = {
    log() {},
    _native: {
      call(cmd, arg) {
        nativeCalls.push({ cmd, args: [arg] });
        return Promise.resolve({ code: 200 });
      },
      callArgs(cmd, args) {
        nativeCalls.push({ cmd, args });
        if (cmd === 'os.getSystemInfo') {
          return Promise.resolve({ workArea: { x: 0, y: 0, width: 1920, height: 1040 } });
        }
        return Promise.resolve({ code: 200 });
      },
      subscribe(event, fn) {
        if (!nativeSubs.has(event)) nativeSubs.set(event, new Set());
        nativeSubs.get(event).add(fn);
        return () => nativeSubs.get(event)?.delete(fn);
      }
    },
    _transport: {
      async request(path, data) {
        apiCalls.push({ path, data });
        if (apiHandler) {
          const out = await apiHandler(path, data);
          if (out !== undefined) return out;
        }
        return { code: 200, data: {} };
      }
    },
    sdk: {
      account: {
        async getCurrent() {
          return {
            userId: '10001',
            profile: { userId: 10001, nickname: '我本人', avatarUrl: 'http://p1.music.126.net/me.jpg', gender: 1 }
          };
        }
      },
      songs: {
        async getMany(ids) {
          return ids.map(id => ({
            id: Number(id),
            name: '歌曲-' + id,
            ar: [{ name: '歌手-' + id }],
            al: { picUrl: 'https://p1.music.126.net/' + id + '.jpg' },
            dt: 210000
          }));
        }
      },
      playback: {
        async pause() {
          playerActions.push({ type: 'playback.pause' });
          playerState = { ...playerState, playback: { ...playerState.playback, status: 'paused' } };
        }
      },
      presentation: {
        songInfo(song) {
          return {
            artistText: (song.ar || []).map(a => a.name).join(' / '),
            coverUrl: (song.al?.picUrl || '').replace(/^http:\/\//, 'https://')
          };
        }
      },
      localMusic: { isLocal: () => false },
      window: { async activate() { nativeCalls.push({ cmd: 'window.activate', args: [] }); } }
    }
  };

  const timers = new Set();
  const sandbox = {
    NiceNCM,
    URL: globalThis.URL,
    BroadcastChannel: FakeBroadcastChannel,
    devicePixelRatio: 1,
    screen: { availLeft: 0, availTop: 0, availWidth: 1920, availHeight: 1040 },
    localStorage: {
      getItem: k => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: k => storage.delete(k)
    },
    document: { createElement: () => ({ style: {}, remove() {} }), body: { appendChild() {} } },
    addEventListener() {},
    setTimeout(fn, ms) {
      const id = globalThis.setTimeout(fn, ms);
      timers.add({ kind: 't', id });
      return id;
    },
    clearTimeout(id) { globalThis.clearTimeout(id); },
    setInterval(fn, ms) {
      const id = globalThis.setInterval(fn, ms);
      timers.add({ kind: 'i', id });
      return id;
    },
    clearInterval(id) { globalThis.clearInterval(id); }
  };
  sandbox.window = sandbox;
  vm.runInNewContext(sdkSource, sandbox, { filename: 'src/sdk/listen-together.js' });
  NiceNCM._together.attachTheme(player, music);

  function emitNative(event, payload) {
    for (const fn of nativeSubs.get(event) || []) fn(payload);
  }
  function cleanup() {
    NiceNCM._together.closeWindow();
    NiceNCM._together._test.reset();
    for (const t of timers) {
      if (t.kind === 't') globalThis.clearTimeout(t.id);
      else globalThis.clearInterval(t.id);
    }
    timers.clear();
  }

  return { together: NiceNCM._together, player, playerActions, apiCalls, nativeCalls, channels, FakeBroadcastChannel, emitNative, cleanup };
}

test('万首列表的普通进度不扫描队列，小窗只接收时间，换歌和缓冲及时刷新', async t => {
  const h = createHarness();
  t.after(h.cleanup);
  let reads = 0;
  const queue = Object.freeze(Array.from({ length: 10000 }, (_, i) => Object.freeze({
    get id() { reads++; return i ? 1000 + i : 'local:private'; },
    name: '曲目 ' + i
  })));
  h.player.emit({queue});
  reads = 0;
  for (let i = 0; i < 120; ++i) h.player.emit({playback:{current:i / 10}});
  assert.equal(reads, 0, '未开小窗时进度更新无需读取任何队列条目');
  await h.together.toggle();
  const launch = h.nativeCalls.find(c => c.cmd === 'winhelper.launchWindow');
  const token = new URL(launch.args[0]).searchParams.get('nicencm-together');
  const popup = new h.FakeBroadcastChannel('NiceNCM.together.' + token);
  const messages = [];
  popup.onmessage = ({data}) => messages.push(data);
  popup.postMessage({ action: 'ready' });
  await new Promise(resolve => setTimeout(resolve, 20));
  const initial = messages.filter(m => m.action === 'state').at(-1).state;
  assert.equal(initial.queue.length, 300);
  assert.equal(initial.queue[0].id, '1001');
  assert.equal(initial.queue.at(-1).id, '1300');
  messages.length = reads = 0;
  for (let i = 0; i < 120; ++i) h.player.emit({playback:{current:12 + i / 10}});
  assert.equal(reads, 0, '小窗播放进度不能读取队列文件或元数据');
  assert.equal(messages.length, 12);
  assert.ok(messages.every(m => m.action === 'progress' && !m.queue && !m.state));
  assert.equal(messages.at(-1).current, 23);
  h.player.emit({ playback:{current:23.5, seekVersion:1} });
  assert.equal(messages.at(-1).current, 23.5, '同一秒内主动跳转仍立即同步');
  h.player.emit({ playback:{buffering:true} });
  assert.equal(messages.at(-1).state.playback.buffering, true);
  assert.ok(reads < 1000, '小窗只读取需要显示的前 300 首在线歌曲');
  h.player.emit({ queue:[queue[35], queue[10]] });
  assert.deepEqual(messages.at(-1).state.queue.map(item => item.id), ['1035', '1010']);
  h.player.emit({song:queue[35], playback:{current:0,buffering:false}});
  assert.equal(messages.at(-1).state.playback.id, '1035');
  popup.close();
});

test('parseInviteInput 支持分享链接、文案提取、双重编码、键值对与短链识别', () => {
  const h = createHarness();
  try {
    const parse = s => {
      const res = h.together.parseInviteInput(s);
      return res ? { ...res } : res;
    };
    assert.deepEqual(
      parse('https://st.music.163.com/listen-together/share/?songId=185809&roomId=room_abc_123&inviterId=20002'),
      { roomId: 'room_abc_123', inviterId: '20002', songId: '185809' }
    );
    assert.deepEqual(
      parse('快来和我一起听歌吧！https://st.music.163.com/listen-together/share/?roomId=rm999&inviterId=88888，打开网易云音乐'),
      { roomId: 'rm999', inviterId: '88888', songId: '' }
    );
    const nested = encodeURIComponent(encodeURIComponent('orpheus://listentogether?roomId=r_nested&inviterId=77777&songId=333'));
    assert.deepEqual(
      parse('https://music.163.com/open?nativeUrl=' + nested),
      { roomId: 'r_nested', inviterId: '77777', songId: '333' }
    );
    assert.deepEqual(
      parse('roomId=rm_kv_123 inviterId=55555'),
      { roomId: 'rm_kv_123', inviterId: '55555', songId: '' }
    );
    assert.deepEqual(
      parse('一起听歌 http://163cn.tv/AbCdEf'),
      { shortUrl: 'http://163cn.tv/AbCdEf' }
    );
    assert.equal(parse('随便说的一句话'), null);
  } finally {
    h.cleanup();
  }
});

test('粘贴邀请链接加入房间、拉取同步队列并支持本地播控出站上报', async () => {
  const h = createHarness(path => {
    if (path === '/api/listen/together/room/check') return { code: 200, data: { joinable: true } };
    if (path === '/api/listen/together/play/invitation/accept') {
      return {
        code: 200,
        data: {
          roomInfo: {
            roomId: 'room-join',
            chatRoomId: 'chat-join',
            creatorId: 20009,
            roomUsers: [
              { userId: 10001, nickname: '我本人' },
              { userId: 20009, nickname: '房主好友', avatarUrl: 'http://p1.music.126.net/host.jpg' }
            ]
          }
        }
      };
    }
    if (path === '/api/listen/together/sync/playlist/get') {
      return { code: 200, data: { playlist: { displayList: { result: ['3001', '3002'] }, version: [{ userId: 20009, version: 1 }] } } };
    }
    if (path === '/api/listen/together/relation/statistics/get/v2') {
      return { code: 200, data: { listenCount: 7, totalConnectionTime: 1800 } };
    }
    if (path === '/api/listen/together/play/command/report') return { code: 200, data: { result: true } };
    return { code: 200, data: {} };
  });

  try {
    await h.together.toggle();
    const token = new URL(h.nativeCalls.find(c => c.cmd === 'winhelper.launchWindow').args[0]).searchParams.get('nicencm-together');
    const popupBus = new h.FakeBroadcastChannel('NiceNCM.together.' + token);
    const replies = new Map();
    popupBus.onmessage = ({ data }) => {
      if (data.action === 'reply' && data.requestId) replies.set(data.requestId, data);
    };
    popupBus.postMessage({ action: 'hello' });
    popupBus.postMessage({ action: 'ready' });
    popupBus.postMessage({
      action: 'joinByLink',
      value: { input: '来一起听：https://st.music.163.com/listen-together/share/?songId=3001&roomId=room-join&inviterId=20009' },
      requestId: 'r-join'
    });
    await new Promise(r => setTimeout(r, 50));

    assert.equal(replies.get('r-join')?.ok, true);
    assert.equal(h.together.status, 'together');
    assert.equal(h.together._test.getState().partner.userId, '20009');
    assert.deepEqual(h.together._test.getState().queue.map(s => s.id), ['3001', '3002']);
    assert.ok(h.playerActions.some(a => a.type === 'play' && a.songId === '3001'));

    // 等待防回环窗口结束后，本地播放与暂停应分别上报 PLAY 和 PAUSE 指令
    await new Promise(r => setTimeout(r, 1300));
    h.player.emit({ playback: { status: 'playing', current: 10 } });
    await new Promise(r => setTimeout(r, 20));
    h.player.emit({ playback: { status: 'paused', current: 20 } });
    await new Promise(r => setTimeout(r, 30));
    const playReport = h.apiCalls.find(c =>
      c.path === '/api/listen/together/play/command/report' &&
      JSON.parse(c.data.commandInfo).commandType === 'PLAY'
    );
    const pauseReport = h.apiCalls.find(c =>
      c.path === '/api/listen/together/play/command/report' &&
      JSON.parse(c.data.commandInfo).commandType === 'PAUSE'
    );
    assert.ok(playReport, '本地继续播放应上报 PLAY 播放指令');
    assert.ok(pauseReport, '本地暂停应上报 PAUSE 播放指令');

    // 在独立窗口中点击同步队列曲目切歌（调用 playQueueSong）
    popupBus.postMessage({ action: 'playQueueSong', value: { songId: '3002' }, requestId: 'r-qplay' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(replies.get('r-qplay')?.ok, true);
    assert.ok(h.playerActions.some(a => a.type === 'play' && a.songId === '3002'));
  } finally {
    h.cleanup();
  }
});

test('独立窗口握手、互关好友排序、发邀请自动建房与复制短链完整流程', async () => {
  const h = createHarness(path => {
    if (path === '/api/listen/together/status/get') return { code: 200, data: { inRoom: false } };
    if (path === '/api/listen/together/mutual/follows/get') {
      return {
        code: 200,
        data: {
          result: [
            { lastListen: false, userInfo: { userId: 20001, nickname: '普通好友', avatarUrl: 'http://p1.music.126.net/u1.jpg', gender: 2 } },
            { lastListen: true, userInfo: { userId: 20002, nickname: '上次一起听好友', remarkName: '小王', avatarUrl: 'http://p1.music.126.net/u2.jpg', gender: 1 } }
          ]
        }
      };
    }
    if (path === '/api/listen/together/room/create') {
      return { code: 200, data: { type: 'NEW_ROOM', roomInfo: { roomId: 'room-001', chatRoomId: 'chat-001', creatorId: 10001, roomUsers: [] } } };
    }
    if (path === '/api/middle/shorturl/generate') {
      return { code: 200, data: { shortUrl: 'http://163cn.tv/Short1' } };
    }
    if (path === '/api/listen/together/invite/message/send') {
      return { code: 200, data: { result: true } };
    }
    return { code: 200, data: {} };
  });

  try {
    await h.together.toggle();
    const launch = h.nativeCalls.find(c => c.cmd === 'winhelper.launchWindow');
    assert.ok(launch, '应调用 winhelper.launchWindow 打开独立窗口');
    const url = launch.args[0];
    assert.match(url, /^orpheus:\/\/orpheus\/pub\/app\.html\?nicencm-together=/);
    const token = new URL(url).searchParams.get('nicencm-together');

    const popupBus = new h.FakeBroadcastChannel('NiceNCM.together.' + token);
    const messages = [];
    const replies = new Map();
    popupBus.onmessage = ({ data }) => {
      messages.push(data);
      if (data.action === 'reply' && data.requestId) replies.set(data.requestId, data);
    };

    popupBus.postMessage({ action: 'hello' });
    assert.ok(messages.some(m => m.action === 'show'));

    popupBus.postMessage({ action: 'ready' });
    await new Promise(r => setTimeout(r, 30));

    const latestState = messages.filter(m => m.action === 'state').at(-1)?.state;
    assert.equal(latestState.friends.status, 'loaded');
    // 上次一起听好友应排在最前，且优先显示备注名
    assert.equal(latestState.friends.items[0].userId, '20002');
    assert.equal(latestState.friends.items[0].displayName, '小王');
    assert.equal(latestState.friends.items[0].lastListen, true);

    // 点击邀请好友：自动建房 + 进入云信 + 发送邀请
    popupBus.postMessage({ action: 'inviteFriend', value: { userId: '20002' }, requestId: 'req-1' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(replies.get('req-1')?.ok, true);
    assert.equal(h.together.status, 'waiting');
    assert.ok(h.apiCalls.some(c => c.path === '/api/listen/together/room/create'));
    assert.ok(h.apiCalls.some(c => c.path === '/api/listen/together/invite/message/send' && c.data.roomId === 'room-001' && c.data.acceptorId === '20002'));
    assert.ok(h.nativeCalls.some(c => c.cmd === 'im.enter' && c.args[0]?.chat_roomid === 'chat-001'));

    // 复制短链
    popupBus.postMessage({ action: 'copyLink', requestId: 'req-2' });
    await new Promise(r => setTimeout(r, 30));
    assert.equal(replies.get('req-2')?.data?.url, 'http://163cn.tv/Short1');

    // 关闭独立窗口不应退出一起听房间
    popupBus.postMessage({ action: 'closed' });
    assert.equal(h.together.active, false);
    assert.equal(h.together.inRoom, true);
    assert.equal(h.together.status, 'waiting');

    // 简洁模式仅在双人一起听状态生效，大厅/邀请视图始终使用标准尺寸
    const inviteRect = await h.together.placement({ pinned: true, compact: true }, false);
    assert.equal(inviteRect.width, 360);
    assert.equal(inviteRect.height, 504);
    const compactRect = await h.together.placement({ pinned: true, compact: true }, true);
    assert.equal(compactRect.width, 344);
    assert.equal(compactRect.height, 82);
  } finally {
    h.cleanup();
  }
});

test('云信实时信令：对方加入、播控同步、防回环以及结束房间全流程', async () => {
  const h = createHarness(path => {
    if (path === '/api/listen/together/room/check') return { code: 200, data: { joinable: true } };
    if (path === '/api/listen/together/room/create') {
      return { code: 200, data: { type: 'NEW_ROOM', roomInfo: { roomId: 'room-sync', chatRoomId: 'chat-sync', creatorId: 10001, roomUsers: [] } } };
    }
    if (path === '/api/listen/together/relation/statistics/get/v2') {
      return { code: 200, data: { listenCount: 42, totalConnectionTime: 7200 } };
    }
    if (path === '/api/listen/together/sync/playlist/get') {
      return { code: 200, data: { playlist: { displayList: { result: ['1001', '1002', '2003'] }, version: [{ userId: 20002, version: 2 }] } } };
    }
    if (path === '/api/listen/together/play/command/report') return { code: 200, data: { result: true } };
    if (path === '/api/listen/together/sync/list/command/report') return { code: 200, data: { result: true } };
    return { code: 200, data: {} };
  });

  try {
    await h.together.toggle();
    const token = new URL(h.nativeCalls.find(c => c.cmd === 'winhelper.launchWindow').args[0]).searchParams.get('nicencm-together');
    const popupBus = new h.FakeBroadcastChannel('NiceNCM.together.' + token);
    popupBus.postMessage({ action: 'hello' });
    popupBus.postMessage({ action: 'ready' });
    popupBus.postMessage({ action: 'createRoom', requestId: 'r-create' });
    await new Promise(r => setTimeout(r, 30));

    // 云信进入回调
    h.emitNative('im.onEnter', { code: 200 });
    assert.equal(h.together._test.getState().imConnected, true);

    // 1. 收到好友加入房间消息 (20002)
    h.emitNative('im.onChatRoomMsg', {
      msg: JSON.stringify({
        content: {
          type: 20002,
          content: { userId: 20002, nickname: '一起听搭子', avatarUrl: 'https://p1.music.126.net/p.jpg' }
        }
      })
    });
    await new Promise(r => setTimeout(r, 40));
    assert.equal(h.together.status, 'togetherOwner');
    assert.equal(h.together._test.getState().partner.userId, '20002');
    assert.equal(h.together._test.getState().stats.listenCount, 42);
    assert.ok(h.apiCalls.some(c => c.path === '/api/listen/together/sync/list/command/report'));
    assert.ok(h.apiCalls.some(c => c.path === '/api/listen/together/play/command/report'));

    // 2. 收到对方切歌指令 (20000)，主播放器自动切到 2003 且不回环上报
    const beforeReports = h.apiCalls.filter(c => c.path === '/api/listen/together/play/command/report').length;
    h.emitNative('im.onChatRoomMsg', {
      msg: JSON.stringify({
        content: {
          type: 20000,
          content: {
            serverSeq: 10,
            clientSeq: 999,
            commandType: 'GOTO',
            formerSongId: '1001',
            targetSongId: '2003',
            playStatus: 'PLAY',
            progress: 15000
          }
        }
      })
    });
    await new Promise(r => setTimeout(r, 40));
    const playAct = h.playerActions.find(a => a.type === 'play' && a.songId === '2003');
    assert.ok(playAct, '收到远端切歌消息后主播放器应切换到目标歌曲');
    assert.equal(playAct.opts.startPosition, 15);
    const afterReports = h.apiCalls.filter(c => c.path === '/api/listen/together/play/command/report').length;
    assert.equal(afterReports, beforeReports, '应用远端指令期间不得回环上报给服务器');

    // 3. 收到对方队列更新 (20001)
    h.emitNative('im.onChatRoomMsg', {
      msg: JSON.stringify({ content: { type: 20001, content: { version: [{ userId: 20002, version: 2 }] } } })
    });
    await new Promise(r => setTimeout(r, 40));
    assert.deepEqual(h.together._test.getState().queue.map(t => t.id), ['1001', '1002', '2003']);

    // 4. 收到对方结束一起听 (20003)
    h.emitNative('im.onChatRoomMsg', {
      msg: JSON.stringify({ content: { type: 20003, content: {} } })
    });
    await new Promise(r => setTimeout(r, 20));
    assert.equal(h.together.status, 'alone');
    assert.equal(h.together.inRoom, false);
  } finally {
    h.cleanup();
  }
});
