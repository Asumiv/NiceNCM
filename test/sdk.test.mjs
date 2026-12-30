import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { createSdkEnvironment, waitFor } from './helpers/sdk-environment.mjs';

const TEST_USER = { userId: 42, nickname: 'Tester', vipType: 0 };

test('Spotify 圆角跟随窗口和全屏生命周期，原版仅恢复原有外形', async () => {
  const sent = [];
  const env = await boot({
    smtcToken: 'fixture', windowPage: '23',
    fetchNowPlaying: async (url, options) => {
      if (!url.endsWith('/window-corners')) return { ok: false };
      sent.push([options.body, options.headers['X-NiceNCM-Token'], options.credentials, options.redirect, options.keepalive]);
      return { ok: true };
    }
  });
  const api = env.window.NiceNCM.sdk.window;
  const initial = sent.length;
  assert.deepEqual(sent.map(([body]) => body.split(' ')[2]), ['restore'], '原版启动从不启用圆角');
  await api.setWindowCorners(false);
  const watch = api.watchWindowCorners();
  const observer = api.observeState(watch.update, env.document);
  await env.settle();
  for (let index = 0; index < 20; index++) env.window.dispatchEvent({ type:'resize' });
  await waitFor(() => sent.length === initial + 3);
  env.window.dispatchEvent({ type:'resize' });
  env.emit('winhelper.onSizeStatus', 'maximize'); // Cancels the pending resize.
  env.window.dispatchEvent({ type:'resize' });
  await env.settle();
  env.emit('winhelper.onSizeStatus', 'restore');
  env.document.fullscreenElement = {};
  env.document.dispatchEvent({ type:'fullscreenchange' });
  env.document.fullscreenElement = null;
  env.document.dispatchEvent({ type:'fullscreenchange' });
  env.emit('winhelper.onSizeStatus', 'minimize');
  observer.dispose();
  watch.dispose();
  env.window.dispatchEvent({ type:'resize' });
  await env.settle();
  const expected = ['restore','restore','round','round','restore','round','restore','round','restore','restore'];
  assert.deepEqual(sent, expected.map((mode, index) => [
    '23 ' + (index + 1) + ' ' + mode, 'fixture', 'omit', 'error', true
  ]));
});

async function smtcFixture(spotify = false) {
  const sent = [];
  let deliver;
  const env = await boot({
    smtcToken: spotify ? undefined : 'fixture',
    fetchNowPlaying: async (url, options) => {
      if (url.endsWith('/smtc/poll')) {
        const cmd = await new Promise(resolve => { deliver = resolve; });
        return { ok: true, json: async () => cmd };
      }
      if (url.endsWith('/smtc')) {
        assert.equal(options.headers['X-NiceNCM-Token'], 'fixture');
        sent.push(JSON.parse(options.body));
      }
      return { ok: true, json: async () => ({ ok: true }) };
    }
  });
  env.window.__NiceNCMToken = 'fixture';
  return { ...env, sent, async send(cmd) {
    await waitFor(() => deliver);
    const fn = deliver;
    deliver = null;
    fn({ track: sent.at(-1).track, ...cmd });
    await env.settle();
  } };
}

test('原版保留回调和播放控制，忽略过期事件并将系统跳转发给原生播放器', async () => {
  const env = await smtcFixture();
  const channel = env.window.channel;
  const actions = [];
  let received = 0;
  channel.registerCall('player.onaction', action => actions.push(action));
  for (const event of ['onLoad', 'onPlayProgress', 'onPlayState', 'onSeek', 'onEnd']) {
    channel.registerCall('audioplayer.' + event, () => { received++; });
  }
  channel.call('player.setInfo', () => {}, [{ playId: '101', songName: 'Song' }]);
  env.emit('audioplayer.onLoad', 'handle', { duration: 179.987, code: 0 });
  env.emit('audioplayer.onPlayState', 'handle', 'play', 1);
  env.emit('audioplayer.onPlayProgress', 'handle', 25.432);
  env.emit('audioplayer.onPlayProgress', 'old', 59);
  await env.settle();
  assert.equal(received, 4);
  assert.equal(env.sent.at(-1).positionMs, 25432);
  assert.equal(env.sent.at(-1).durationMs, 179987);
  assert.equal(env.sent.at(-1).playing, true);
  await env.send({ action: 'seek', positionMs: 87654 });
  assert.equal(env.audio.seeks.at(-1)[0], 'handle');
  assert.equal(env.audio.seeks.at(-1)[2], 87.654);
  await env.send({ action: 'next', track: 0 });
  await env.send({ action: 'prev' });
  assert.deepEqual(actions, ['prev']);
  env.window.dispatchEvent({ type: 'pagehide' });
  assert.equal(env.sent.at(-1).track, 0);
});

test('Spotify 连续进度和同一秒内的跳转更新 SMTC，缓冲时冻结系统时间线', async () => {
  const env = await smtcFixture(true);
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  await session.view.play(songCopy(101));
  const playId = session.view.player.getState().playback.playId;
  env.emit('audioplayer.onPlayProgress', playId, 16.01);
  await waitFor(() => env.sent.at(-1)?.positionMs === 16010);
  await env.send({ action: 'seek', positionMs: 16234 });
  await waitFor(() => env.sent.at(-1)?.positionMs === 16234);
  env.emit('audioplayer.onBuffering', playId, true);
  await waitFor(() => !env.sent.at(-1).playing);
  env.emit('audioplayer.onBuffering', playId, false);
  await waitFor(() => env.sent.at(-1).playing);
  await session.dispose();
  assert.equal(env.sent.at(-1).track, 0);
});

test('原版首次启动从播放器时间条读取时长，加载音频后使用原生精度', async () => {
  const env = await smtcFixture();
  env.document.querySelectorAll = () => [{
    querySelector: key => key === '.track' ? { getBoundingClientRect: () => ({ width: 100 }) }
      : { textContent: '00:18 / 03:00' },
    getBoundingClientRect: () => ({ width: 1000 })
  }];
  env.window.channel.call('player.setInfo', () => {}, [{ playId: '101', songName: 'Song' }]);
  await waitFor(() => env.sent.at(-1)?.positionMs === 18000);
  assert.equal(env.sent.at(-1).durationMs, 180000);
  env.window.channel.registerCall('audioplayer.onLoad', () => {});
  env.emit('audioplayer.onLoad', 'h', { duration: 180.543, code: 0 });
  await waitFor(() => env.sent.at(-1)?.durationMs === 180543);
  env.window.dispatchEvent({ type: 'pagehide' });
});

test('原版冷启动读取同一首歌的暂停进度，无需启动音频', async () => {
  const env = await smtcFixture();
  env.storageMap.setItem('NiceNCM.original.timeline', JSON.stringify({ id: '101', current: 24.8, duration: 180 }));
  env.window.channel.call('player.setInfo', () => {}, [{ playId: '101', songName: 'Song' }]);
  await waitFor(() => env.sent.at(-1)?.positionMs === 24800);
  assert.equal(env.sent.at(-1).playing, false);
  assert.equal(env.audio.plays.length, 0);
  env.window.dispatchEvent({ type: 'pagehide' });
});
const SONG_101 = {
  id: 101, name: '第一首', dt: 180000, fee: 0,
  ar: [{ id: 1, name: '歌手甲' }], al: { id: 1, name: '专辑甲', picUrl: 'https://p1.music.126.net/a.jpg' }
};
const SONG_102 = {
  id: 102, name: '第二首', dt: 200000, fee: 0,
  ar: [{ id: 2, name: '歌手乙' }], al: { id: 2, name: '专辑乙', picUrl: 'https://p2.music.126.net/b.jpg' }
};
const SONG_103 = {
  id: 103, name: '第三首', dt: 210000, fee: 0,
  ar: [{ id: 3, name: '歌手丙' }], al: { id: 3, name: '专辑丙', picUrl: 'https://p3.music.126.net/c.jpg' }
};
const SONGS = new Map([SONG_101, SONG_102, SONG_103].map(song => [String(song.id), song]));

function songCopy(id) {
  return JSON.parse(JSON.stringify(SONGS.get(String(id))));
}

function createApi() {
  const tracks = { 9000: [101, 102], 9001: [101, 102, 103] };
  const playlist = (id, name, extra = {}) => ({
    id: Number(id), name, trackCount: (tracks[id] || []).length,
    trackIds: (tracks[id] || []).map(songId => ({ id: songId, v: 1 })),
    creator: { userId: TEST_USER.userId }, subscribed: false, specialType: 0, ...extra
  });
  const userPlaylists = [
    playlist(9000, '我喜欢的音乐', { specialType: 5 }),
    playlist(9001, '我的测试歌单')
  ];
  return async function api(path, params) {
    switch (path) {
      case '/api/w/nuser/account/get':
        return { code: 200, profile: TEST_USER, account: { id: TEST_USER.userId } };
      case '/api/v3/song/detail': {
        const requested = JSON.parse(params.c || '[]').map(item => String(item.id));
        return { code: 200, songs: requested.map(songCopy) };
      }
      case '/api/search/song/list/page':
        return { code: 200, data: { resources: [{ resourceId: 101, baseInfo: { simpleSongData: songCopy(101) },
          extInfo: { lyrics: null }, alg: 'test' }], totalCount: 1, hasMore: false } };
      case '/api/song/enhance/player/url/v1': {
        const id = JSON.parse(params.ids)[0];
        return { code: 200, data: [{ id, url: `https://cdn.example.test/${id}.mp3`, br: 320000,
          size: 1024000, md5: `md5-${id}`, expi: 3600, time: SONGS.get(String(id)).dt,
          level: 'standard', format: 'mp3', type: 'mp3', code: 200, fee: 0 }] };
      }
      case '/api/song/lyric/v1':
        return { code: 200, lrc: { lyric: '[00:01.00]第一行\n[00:05.50]第二行' },
          tlyric: { lyric: '[00:01.00]First line\n[00:05.50]Second line' } };
      case '/api/v6/playlist/detail': {
        const id = String(params.id);
        if (!tracks[id]) return { code: 404 };
        return { code: 200, playlist: playlist(id, id === '9000' ? '我喜欢的音乐' : '测试歌单',
          { specialType: id === '9000' ? 5 : 0 }) };
      }
      case '/api/user/playlist':
        return { code: 200, playlist: userPlaylists.map(item => ({ ...item })), more: false };
      case '/api/v1/playlist/manipulate/tracks':
        return { code: 200, count: 1 };
      case '/api/song/like':
        return { code: 200 };
      case '/api/v3/discovery/recommend/songs':
        return { code: 200, data: { dailySongs: [songCopy(103)] } };
      case '/api/v1/radio/get':
        return { code: 200, data: [songCopy(101), songCopy(102)] };
      default:
        return { code: 200, data: {} };
    }
  };
}

async function boot(options = {}) {
  const env = createSdkEnvironment({ api: createApi(), ...options });
  await env.window.NiceNCM.start();
  return env;
}

function failNativeLoads(env, count) {
  const channel = env.window.channel, call = channel.call;
  const failed = [];
  channel.call = (name, callback, args) => {
    if (name !== 'audioplayer.load' || failed.length >= count) return call(name, callback, args);
    const [id, info] = args;
    failed.push(info);
    callback({ code: 0 });
    env.emit('audioplayer.onLoad', id, { code: -7 });
    env.emit('audioplayer.onEnd', id, { code: -7 });
  };
  return failed;
}

test('缓存查询不阻塞播放，同曲重试、切歌和停止后忽略旧查询，保留原生加载结果', async () => {
  const env = await boot();
  const { playback, audioCache } = env.window.NiceNCM.sdk;
  const channel = env.window.channel, call = channel.call, probes = [];
  channel.call = (name, cb, args) => {
    if (name !== 'storage.queryNewCacheTrack') return call(name, cb, args);
    probes.push(cached => cb({ ...args[0], cached }));
  };
  failNativeLoads(env, 1);
  const started = await playback.play(101);
  assert.equal(started.status, 'playing');
  assert.equal(audioCache.getState().cacheErrors, 0, '开始播放无需等到查询超时');
  assert.equal(probes.length, 2);
  probes[1]('100');
  await env.settle();
  probes[0](2);
  await env.settle();
  const first = playback.getState().audioCache;
  assert.equal(first.cachePercent, 100);
  assert.equal(first.cacheComplete, true);
  assert.equal(first.openWholeCached, false);
  assert.equal(first.preloadWholeCached, false);
  assert.ok(Object.isFrozen(first));
  await playback.play(102);
  await playback.play(103);
  probes[2](100);
  await env.settle();
  assert.equal(playback.getState().audioCache.cachePercent, null);
  await playback.stop();
  probes[3](100);
  await env.settle();
  assert.equal(playback.getState().audioCache, null);
});

test('先到的缓存信息不会被加载回调覆盖，缓存接口异常仍能播放', async () => {
  const env = await boot();
  const { playback, audioCache } = env.window.NiceNCM.sdk;
  const channel = env.window.channel, call = channel.call;
  channel.call = (name, cb, args) => {
    if (name !== 'storage.queryNewCacheTrack') return call(name, cb, args);
    if (args[0].songId === '102') throw new Error('cache unavailable');
    cb({ ...args[0], cached: 43 });
  };
  const first = await playback.play(101);
  assert.equal(first.audioCache.cachePercent, 43);
  assert.equal(first.audioCache.openWholeCached, false);
  assert.equal((await playback.play(102)).status, 'playing');
  assert.equal(audioCache.getState().cacheErrors, 1);
  await playback.stop();
});

test('原生加载失败后刷新在线地址，保留音质和续播位置，不发布中途错误或结束事件', async () => {
  const api = createApi(), levels = [];
  const env = await boot({ async api(path, params) {
    const response = await api(path, params);
    if (path === '/api/song/enhance/player/url/v1') {
      levels.push(params.level);
      response.data[0].level = params.level;
      response.data[0].url += '?request=' + levels.length;
    }
    return response;
  } });
  const { playback } = env.window.NiceNCM.sdk;
  await playback.play(101, { level: 'hires' });
  await playback.stop();
  const failed = failNativeLoads(env, 1), statuses = [];
  playback.subscribe(state => statuses.push(state.status));
  const result = await playback.play(101, { level: 'hires', startPosition: 37 });
  assert.deepEqual(levels, ['hires', 'hires']);
  assert.match(failed[0].musicurl, /request=1$/);
  assert.match(env.audio.loaded.get(result.playId).musicurl, /request=2$/);
  assert.notEqual(result.playId, failed[0].playId);
  assert.equal(env.audio.stops.at(-1), failed[0].playId);
  assert.deepEqual(env.audio.seeks.map(([id, , time]) => [id, time]), [[result.playId, 37]]);
  assert.equal(env.audio.plays.length, 2);
  env.emit('audioplayer.onEnd', failed[0].playId, { code: 0 });
  assert.ok(statuses.every(status => status === 'loading' || status === 'playing'));
  assert.equal(playback.getState().status, 'playing');
  await playback.stop();
});

test('在线歌曲只重试一次，连续失败后清除地址，本地文件不重试', async () => {
  const env = await boot(), { playback, audioCache, localMusic } = env.window.NiceNCM.sdk;
  const failed = failNativeLoads(env, 2);
  await assert.rejects(playback.play(101), { code: 'LOAD_FAILED', nativeCode: -7 });
  assert.equal(failed.length, 2);
  assert.deepEqual(env.audio.stops, failed.map(info => info.playId));
  assert.equal(playback.getState().status, 'error');
  assert.equal(playback.getState().playId, null);
  assert.equal(env.audio.plays.length, 0);
  await playback.play(101);
  assert.equal(audioCache.getState().urlRequests, 3);
  const channel = env.window.channel, call = channel.call;
  channel.call = (name, callback, args) => name === 'os.isFileExist' ? callback(true) : call(name, callback, args);
  const localFailures = failNativeLoads(env, 2);
  await assert.rejects(playback.play(localMusic.create('C:/test.flac')), { code: 'LOAD_FAILED' });
  assert.equal(localFailures.length, 1);
  assert.equal(audioCache.getState().urlRequests, 3);
});

test('刷新音源期间切歌，过期请求不能加载或停止新歌', async () => {
  const api = createApi();
  let release, requests = 0;
  const env = await boot({ async api(path, params) {
    if (path === '/api/song/enhance/player/url/v1' && ++requests === 2)
      await new Promise(resolve => { release = resolve; });
    return api(path, params);
  } });
  const { playback } = env.window.NiceNCM.sdk;
  const failed = failNativeLoads(env, 1);
  const cancelled = assert.rejects(playback.play(101), { code: 'CANCELLED' });
  await waitFor(() => release);
  const next = await playback.play(102);
  release();
  await cancelled;
  assert.deepEqual(env.audio.stops, [failed[0].playId]);
  assert.deepEqual([...env.audio.loaded.keys()], [next.playId]);
  assert.equal(playback.getState().playId, next.playId);
  await playback.stop();
});

test('重试加载时取消播放，迟到的成功事件不能恢复播放', async () => {
  const env = await boot(), { playback } = env.window.NiceNCM.sdk;
  const channel = env.window.channel, call = channel.call;
  let pending;
  channel.call = (name, callback, args) => {
    if (name !== 'audioplayer.load') return call(name, callback, args);
    pending = args[0];
    callback({ code: 0 });
  };
  const failed = failNativeLoads(env, 1);
  const cancelled = assert.rejects(playback.play(101), { code: 'CANCELLED' });
  await waitFor(() => pending);
  await playback.stop();
  env.emit('audioplayer.onLoad', pending, { code: 0, duration: 180 });
  await cancelled;
  assert.deepEqual(env.audio.stops, [failed[0].playId, pending]);
  assert.equal(env.audio.plays.length, 0);
  assert.equal(playback.getState().status, 'idle');
  pending = null;
  const replay = playback.play(101);
  await waitFor(() => pending);
  env.emit('audioplayer.onLoad', pending, { code: '0', duration: 180 });
  assert.equal((await replay).status, 'playing');
  await playback.stop();
});

test('切歌停止失败时保留原生句柄、队列与事件订阅，允许再次停止', async () => {
  const env = await boot();
  const player = env.window.NiceNCM.sdk.player.createSession();
  await player.play(songCopy(101), { queue: [songCopy(101), songCopy(102)], source: 'old' });
  const previous = player.getState();
  const channel = env.window.channel, call = channel.call;
  channel.call = (name, callback, args) => name === 'audioplayer.stop'
    ? callback({ code: 500 }) : call(name, callback, args);
  await assert.rejects(player.play(songCopy(103), { queue: [songCopy(103)], source: 'new' }),
    error => error.code === 'STOP_FAILED');
  channel.call = call;
  const current = player.getState();
  assert.equal(current.song, previous.song);
  assert.equal(current.source, 'old');
  assert.equal(current.queue, previous.queue);
  assert.equal(current.playback.playId, previous.playback.playId);
  env.emit('audioplayer.onPlayProgress', current.playback.playId, 19);
  assert.equal(player.getState().playback.current, 19);
  await player.stop();
  assert.deepEqual(env.audio.stops, [previous.playback.playId]);
  await player.dispose();
});

test('连续两次切歌共用一次原生停止，失败后仍恢复最初的播放队列', async () => {
  const env = await boot();
  const player = env.window.NiceNCM.sdk.player.createSession();
  await player.play(songCopy(101), { queue: [songCopy(101)], source: 'old' });
  const previous = player.getState();
  const channel = env.window.channel, call = channel.call;
  const callbacks = [];
  channel.call = (name, cb, args) => name === 'audioplayer.stop'
    ? callbacks.push(cb) : call(name, cb, args);
  const first = player.play(songCopy(102), { queue: [songCopy(102)] });
  const second = player.play(songCopy(103), { queue: [songCopy(103)] });
  assert.equal(callbacks.length, 1);
  callbacks[0]({ code: 500 });
  const results = await Promise.allSettled([first, second]);
  assert.ok(results.every(result => result.status === 'rejected'));
  assert.equal(player.getState().queue, previous.queue);
  assert.equal(player.getState().playback.playId, previous.playback.playId);
  channel.call = call;
  await player.dispose();
});

test('首次读取失败后切换账号，也不会接管上个账号在内存中的队列', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk, player = sdk.player.createSession();
  const writes = [];
  const persistence = sdk.persistence.attach(player, { store: {
    async read(owner) { if (owner === '111') throw Error('read failed'); return null; },
    async save(owner, data) { writes.push([owner, data.songId]); }
  } });
  await assert.rejects(persistence.restore('111', true), /read failed/);
  await player.play(songCopy(101));
  await persistence.restore('222', true);
  await persistence.prepareExit();
  assert.equal(player.getState().song, null);
  assert.deepEqual(writes, []);
  persistence.dispose();
  await player.dispose();
});

for (const scenario of ['停止失败', '切换时退出', '重试恢复']) {
  test('账号隔离：' + scenario + '不会用旧账号覆盖新队列', async () => {
    const env = await boot();
    const sdk = env.window.NiceNCM.sdk, player = sdk.player.createSession();
    const saves = [];
    const store = {
      async read(owner) {
        return owner === '222' ? { version: 1, queue: [songCopy(103)], songId: '103' } : null;
      },
      async save(owner, data) { saves.push([owner, data.songId]); }
    };
    const persistence = sdk.persistence.attach(player, { store });
    await persistence.restore('111', true);
    await player.play(songCopy(101));
    await persistence.flush();
    if (scenario === '切换时退出') {
      await Promise.all([persistence.restore('222', true), persistence.prepareExit()]);
    } else {
      const channel = env.window.channel, call = channel.call;
      channel.call = (name, ...args) => {
        if (name === 'audioplayer.stop') throw Error('stop failed');
        return call(name, ...args);
      };
      await assert.rejects(persistence.restore('222', true), /stop failed/);
      channel.call = call;
      if (scenario === '重试恢复') {
        await persistence.retry();
        assert.equal(player.getState().song.id, '103');
        await player.seek(12);
      }
      await persistence.prepareExit();
    }
    const expected = [['111', '101']];
    if (scenario === '重试恢复') expected.push(['222', '103']);
    assert.deepEqual(saves, expected);
    persistence.dispose();
    await player.dispose();
  });
}

for (const failure of ['SQL 错误', '保存超时']) {
  test(failure + '仍会停止播放并退出客户端', async () => {
    const env = await boot();
    const app = env.window.NiceNCM;
    app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
    const channel = env.window.channel, call = channel.call, diagnostics = [];
    app._postDiagnostic = stage => diagnostics.push(stage);
    let complete;
    channel.call = (name, cb, args) => {
      if (name !== 'storage.execsql') return call(name, cb, args);
      const [id, sql] = args;
      const done = code => env.emit('storage.onexecsqldone', id, code, []);
      if (sql.startsWith('INSERT OR REPLACE INTO nicencm_player_session_v1')) {
        if (failure === '保存超时') complete = () => done(0);
        else queueMicrotask(() => done(1));
      } else queueMicrotask(() => done(0));
    };
    const session = app.sdk.music.createSession();
    await session.view.initialized;
    await session.view.play(songCopy(101));
    const timeout = env.window.setTimeout;
    env.window.setTimeout = (fn, ms) => timeout(fn, ms === 1200 ? 25 : ms);
    await session.view.close(true);
    assert.ok(diagnostics.includes('frontend.leave.save'));
    assert.equal(env.audio.stops.length, 1);
    assert.equal(env.calls.filter(c => c.name === 'app.exit').length, 1);
    complete?.();
    await session.dispose({ unloading: true });
  });
}

test('从动态推荐切换到普通歌单时，首次随机播放立即生效', async () => {
  const env = await boot();
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { play, initialized, player } = session.view;
  await initialized;
  const queue = [101, 102, 103].map(songCopy);
  await play(queue[0], { queue, source: 'roaming', shuffle: true });
  assert.equal(player.getState().shuffle, false);
  await play(queue[1], { queue, source: 'playlist:9001', shuffle: true });
  assert.equal(player.getState().shuffle, true);
  assert.equal(player.getState().song.id, 102);
  await session.dispose();
});

test('NowPlaying 不输出本地文件路径，短音频元数据按毫秒换算', async () => {
  const env = await boot();
  const app = env.window.NiceNCM, sdk = app.sdk;
  let output;
  app.publishNowPlaying = (...args) => { output = args; };
  sdk.nowPlaying.configure({ fileOutput: true });
  const publish = name => {
    const song = sdk.localMusic.create('C:/Users/PrivateDir/' + name + '.mp3', { title: 'sample', duration: 8000 });
    sdk.nowPlaying.publish({ song, playback: { status: 'loading', duration: 0 } });
    assert.doesNotMatch(output.join(''), /PrivateDir|orpheus:|\.mp3/i);
    return JSON.parse(output[2]);
  };
  const first = publish('one');
  assert.equal(first.duration, 8);
  assert.equal(first.durationHuman, '0:08');
  assert.equal(first.id, publish('one').id);
  assert.notEqual(first.id, publish('two').id);
});

test('Spotify 关闭到托盘保留播放，系统关闭读取最新设置', async () => {
  const env = await boot();
  let behavior = 'tray';
  const session = env.window.NiceNCM.sdk.music.createSession({ persist:false, getCloseBehavior: () => behavior });
  await session.view.initialized;
  await session.view.play(songCopy(101));
  await session.view.close();
  assert.ok(env.calls.some(c => c.name === 'winhelper.showWindow' && c.args[0] === 'hide'));
  assert.equal(env.audio.stops.length, 0);
  assert.ok(!env.calls.some(c => c.name === 'app.exit'));
  env.emit('trayicon.onclick');
  await waitFor(() => env.calls.some(c => c.name === 'winhelper.bringWindowToTop'));
  behavior = 'exit';
  env.emit('winhelper.onclose');
  await waitFor(() => env.calls.some(c => c.name === 'app.exit'));
  assert.equal(env.audio.stops.length, 1);
  await session.dispose();
});

test('每次右击时托盘底色和菜单都跟随 Spotify 外观，包括系统切换', async () => {
  const env = await boot();
  env.window.screen = { availWidth:1920, availHeight:1040 };
  let systemLight = true;
  env.window.matchMedia = query => ({matches:query === '(prefers-color-scheme: light)' && systemLight});
  const session = env.window.NiceNCM.sdk.music.createSession({persist:false});
  await session.view.initialized;
  await session.view.play(songCopy(101));
  const launches = () => env.calls.filter(c => c.name === 'winhelper.launchWindow');
  async function verify(appearance, light) {
    env.storageMap.setItem('nicencm.theme-settings.v1.spotify', JSON.stringify({appearance}));
    const count = launches().length;
    env.emit('trayicon.onrightclick', 1800, 1000);
    await waitFor(() => launches().length > count);
    assert.equal(launches().at(-1).args[2].bk_color, light ? '#ffffff' : '#181818');
    const menu = JSON.parse(env.storageMap.getItem('nicencm.trayMenu.state.v1'));
    assert.equal(menu.light, light);
    assert.equal(menu.artist, '歌手甲');
    assert.equal(menu.title, SONG_101.name);
    assert.ok(menu.cover.startsWith('orpheus://cache?https://p1.music.126.net/a.jpg'));
  }
  await verify('dark', false);
  await verify('system', true);
  systemLight = false;
  await verify('system', false);
  env.window.__NiceNCMSystemTheme = 'light';
  await verify('system', true);
  env.window.__NiceNCMSystemTheme = 'dark';
  await verify('system', false);
  delete env.window.__NiceNCMSystemTheme;
  await verify('light', true);
  await session.dispose();
});

test('原版和 Spotify 共用一个托盘右键回调，反复右击每次只启动一个 Spotify 菜单', async t => {
  const env = await boot();
  const app = env.window.NiceNCM;
  const channel = env.window.channel;
  const event = 'trayicon.onrightclick';
  env.window.screen = { availWidth: 1920, availHeight: 1040 };
  const launches = () => env.calls.filter(c => c.name === 'winhelper.launchWindow');
  let original = 0;
  const openOriginal = () => { original++; };
  app._native.routeSpotifyTray();
  channel.registerCall(event, openOriginal);
  env.emit(event);
  assert.equal(original, 1, 'Spotify 接管之前仍有可用菜单');
  const session = app.sdk.music.createSession({ persist: false });
  t.after(() => session.dispose());
  await session.view.initialized;
  channel.registerCall(event, openOriginal);
  for (let i = 1; i <= 3; i++) {
    env.emit(event, 1800, 1000);
    await waitFor(() => launches().length >= i);
    assert.equal(launches().length, i);
    assert.match(launches().at(-1).args[0], /[?]nicencm-tray=/);
    assert.equal(original, 1);
  }
});

test('托盘右键菜单在工作区内独立打开，只接受当前菜单的一次退出操作', async () => {
  const env = await boot();
  env.window.screen = { availWidth:1920, availHeight:1040 };
  const session = env.window.NiceNCM.sdk.music.createSession({ persist:false, getCloseBehavior: () => 'tray' });
  await session.view.initialized;
  env.emit('trayicon.onrightclick', 1910, 1070);
  await waitFor(() => env.calls.some(c => c.name === 'winhelper.launchWindow'));
  const [url, bounds, flags] = env.calls.find(c => c.name === 'winhelper.launchWindow').args;
  const token = new URL(url).searchParams.get('nicencm-tray');
  assert.ok(token && !flags.taskbarButton && !flags.visible);
  assert.ok(bounds.x + bounds.width <= 1920 && bounds.y + bounds.height <= 1040 && bounds.width === 280 && bounds.height === 184);
  const send = id => env.window.dispatchEvent({ type:'storage', key:'nicencm.trayMenu.action.v1',
    newValue:JSON.stringify({token:id, action:'exit'}) });
  send('stale');
  await env.settle();
  assert.ok(!env.calls.some(c => c.name === 'app.exit'));
  send(token);
  await waitFor(() => env.calls.some(c => c.name === 'app.exit'));
  send(token);
  await env.settle();
  assert.equal(env.calls.filter(c => c.name === 'app.exit').length, 1);
  await session.dispose();
});

test('歌手与专辑按 ID 载入，分类搜索保留分页参数，缺失专辑信息时补全曲目', async () => {
  const artist = { id: 7, name: '甲', albumSize: 2 };
  const album = { id: 8, name: '唱片', artists: [artist], picUrl: 'https://p1.music.126.net/a.jpg' };
  const fallback = createApi();
  const env = await boot({ api: (path, params) => {
    switch (path) {
      case '/api/v1/artist/7': return { code: 200, artist, hotSongs: [songCopy(101)] };
      case '/api/artist/albums/7': return { code: 200, artist, hotAlbums: [album], more: true };
      case '/api/discovery/simiArtist': return { code: 200, artists: [artist] };
      case '/api/v1/album/8': return { code: 200, album, songs: [{ id: 101, name: '曲目', ar: [artist] }] };
      case '/api/cloudsearch/pc': return params.type === '10'
        ? { code: 200, result: { albums: [album], albumCount: 2 } }
        : { code: 200, result: { artists: [artist], artistCount: 1 } };
      default: return fallback(path, params);
    }
  } });
  const { artists, albums } = env.window.NiceNCM.sdk;
  assert.equal((await artists.get('7')).items[0].id, 101);
  assert.equal((await artists.getAlbums(7, { limit: 1 })).more, true);
  assert.equal((await artists.getSimilar(7))[0].id, 7);
  assert.equal(env.apiRequests.at(-1).params.artistid, '7');
  const record = await albums.get(8);
  assert.equal(record.meta.name, album.name);
  assert.equal(record.items[0].al.id, 8);
  assert.equal(record.items[0].al.picUrl, album.picUrl);
  assert.equal((await artists.search('  甲 ')).items[0].id, 7);
  assert.equal((await albums.search('甲', { offset: 1, limit: 1 })).more, false);
  assert.deepEqual(env.apiRequests.filter(x => x.path === '/api/cloudsearch/pc')
    .map(({ params: p }) => [p.s, p.type, p.offset, p.limit]), [['甲', '100', '0', '30'], ['甲', '10', '1', '1']]);
  const count = env.apiRequests.length;
  await assert.rejects(artists.get('7/../1'), /positive integer/);
  await assert.rejects(albums.get(0), /positive integer/);
  await assert.rejects(artists.setFollowed(7, 'yes'), /boolean/);
  await assert.rejects(albums.search(' '), /keyword/);
  await assert.rejects(artists.getSongs(7, { offset: -1 }), /offset/);
  assert.equal(env.apiRequests.length, count);
});

test('歌手切换忽略迟到响应，历史恢复不污染队列，关注成功后才更新状态', async () => {
  let release, rejectFollow = true;
  const fallback = createApi();
  const env = await boot({ api: async (path, params) => {
    if (path === '/api/v1/artist/1') await new Promise(resolve => { release = resolve; });
    if (path.startsWith('/api/v1/artist/')) return { code: 200, artist: { id: Number(path.at(-1)) }, hotSongs: [songCopy(102)] };
    if (path === '/api/artist/follow/count/get') return { code: 200, data: { fansCnt: 8, isFollow: false } };
    if (path === '/api/artist/sub' || path === '/api/artist/unsub') return { code: rejectFollow ? 500 : 200 };
    if (path === '/api/artist/albums/2') return { code: 200, hotAlbums: [{ id: params.offset === '0' ? 201 : 202 }], more: params.offset === '0' };
    if (path === '/api/discovery/simiArtist') return { code: 301 };
    return fallback(path, params);
  } });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { library, player } = session.view;
  await session.view.initialized;
  const first = library.open('artist', '1');
  await waitFor(() => release);
  await library.open('artist', '2');
  release();
  await first;
  assert.equal(library.getState().artist.meta.id, 2);
  await library.open('artistAlbums', 2);
  await library.load('artistAlbums', 2, true);
  assert.equal(library.getState().artistAlbums.items.length, 2);
  assert.equal(library.findSong(201), undefined);
  assert.equal(library.findSong(102).id, 102);
  await library.open('similar', 2);
  assert.equal(library.getState().similar.error.code, 301);
  assert.equal(library.getState().artist.items.length, 1);
  await library.open('artistStats', 2);
  await assert.rejects(library.setFollowed(2, true));
  assert.equal(library.getState().artistStats.meta.followed, false);
  rejectFollow = false;
  await library.setFollowed(2, true);
  assert.equal(env.apiRequests.at(-1).params.artistIds, '[2]');
  assert.equal(library.getState().artistStats.meta.fans, 9);
  await library.open('artistStats', 3);
  await library.open('artistStats', 2);
  assert.equal(library.getState().artistStats.meta.followed, true);
  await library.setFollowed(2, false);
  assert.equal(env.apiRequests.at(-1).path, '/api/artist/unsub');
  assert.equal(library.getState().artistStats.meta.fans, 8);
  assert.equal(player.getState().queue.length, 0);
  await session.dispose();
});

test('歌手全部歌曲只在播放到末尾时续页，切换歌手不改变原队列，最后一页正常结束', async () => {
  const fallback = createApi();
  const env = await boot({ api: (path, params) => {
    if (path !== '/api/v1/artist/songs') return fallback(path, params);
    const first = params.id === '7' && params.offset === '0';
    return { code: 200, songs: [songCopy(params.id === '8' ? 103 : first ? 101 : 102)], more: first, total: 2 };
  } });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { library, player, play } = session.view;
  await session.view.initialized;
  await library.open('artistSongs', '7');
  const { items, source } = library.getState().artistSongs;
  await play(items[0], { queue: items, source });
  await library.open('artistSongs', '8');
  assert.equal(player.getState().queue.length, 1);
  await player.next();
  assert.equal(String(player.getState().song.id), '102');
  assert.equal(player.getState().dynamic, false);
  assert.equal(player.getState().queue.length, 2);
  assert.deepEqual(env.apiRequests.filter(x => x.path === '/api/v1/artist/songs').map(x =>
    [x.params.id, x.params.offset]), [['7', '0'], ['8', '0'], ['7', '1']]);
  await player.next({ ended: true });
  assert.equal(String(player.getState().song.id), '102');
  await session.dispose();
});

test('音乐 SDK 完整暴露账号、曲库、歌词、播放与 NowPlaying 接口', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk;
  assert.equal(env.window.NiceNCM.sdkVersion, 17);
  for (const name of ['account', 'songs', 'localMusic', 'lyrics', 'music', 'themeSettings', 'playback',
    'audioCache', 'player', 'persistence', 'shortcuts', 'settings', 'librarySnapshots', 'coverColors',
    'presentation', 'window', 'artwork', 'systemMedia', 'cache', 'playlists', 'recommendations', 'nowPlaying']) {
    assert.ok(sdk[name], `sdk.${name} 应存在`);
  }
  assert.equal(typeof sdk.account.getCurrent, 'function');
  assert.equal(typeof sdk.songs.getUrl, 'function');
  assert.equal(typeof sdk.playlists.syncTracks, 'function');
  assert.equal(typeof sdk.recommendations.getHeartMode, 'function');
  assert.equal(typeof sdk.nowPlaying.getState, 'function');
  assert.equal(typeof sdk.settings.getNowPlaying, 'function');
  assert.deepEqual(JSON.parse(JSON.stringify(sdk.settings.getNowPlaying())), { webApi: false, fileOutput: false, port: 9863 });
  assert.equal(sdk.playback.getState().status, 'idle');
  assert.equal(env.window.__sdkFixtureLoaded, true);
});

test('账号、歌曲、歌单与推荐 API 通过桌面加密通道工作', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk;
  const account = await sdk.account.getCurrent();
  assert.equal(account.userId, '42');

  const many = await sdk.songs.getMany([101, '102']);
  assert.deepEqual(Array.from(many, item => item.name), ['第一首', '第二首']);
  assert.equal((await sdk.songs.get(103)).name, '第三首');
  assert.equal((await sdk.songs.search('测试')).items[0].alg, 'test');
  const url = await sdk.songs.getUrl(101, 'lossless');
  assert.equal(url.level, 'standard');
  assert.match(url.url, /cdn\.example\.test/);

  const page = await sdk.playlists.get(9001);
  assert.equal(page.name, '测试歌单');
  const tracks = await sdk.playlists.getTracks(9001, { limit: 2 });
  assert.deepEqual(Array.from(tracks, item => item.id), [101, 102]);
  assert.equal((await sdk.playlists.listCreated()).items.length, 2);
  assert.equal((await sdk.playlists.listSubscribed()).items.length, 0);
  assert.equal((await sdk.playlists.getLiked()).id, 9000);
  assert.deepEqual(Array.from(await sdk.songs.getLikedIds()), ['101', '102']);
  await sdk.playlists.addTrack(9001, 103);
  await sdk.playlists.removeTrack(9001, 103);
  await sdk.songs.like(103);
  await sdk.songs.unlike(103);

  assert.equal((await sdk.recommendations.getDailySongs()).length, 1);
  assert.equal((await sdk.recommendations.getPrivateRoaming()).length, 2);
  assert.match(env.apiRequests.find(item => item.path === '/api/v3/song/detail').params.c, /"id":101/);
  assert.ok(env.apiRequests.find(item => item.path === '/api/song/enhance/player/url/v1' && item.params.level === 'lossless'));
  assert.ok(env.apiRequests.find(item => item.path === '/api/v1/playlist/manipulate/tracks' && item.params.op === 'add'));
  await assert.rejects(() => sdk.songs.getUrl(0), /positive integer/);
});

test('歌词解析支持多时间戳、翻译、音译与逐字歌词', async () => {
  const env = await boot();
  const lyrics = env.window.NiceNCM._lyrics;
  const parsed = lyrics.parse({
    lrc: { lyric: '[00:01.00][00:03.00]你好\n[00:05.50]世界' },
    tlyric: { lyric: '[00:01.00]Hello\n[00:05.50]World' },
    romalrc: { lyric: '[00:01.00]ni hao\n[00:05.50]shi jie' }
  });
  assert.equal(parsed.synced, true);
  assert.equal(parsed.lines.length, 3);
  assert.equal(parsed.lines[0].text, '你好');
  assert.equal(parsed.lines[0].translation, 'Hello');
  assert.equal(parsed.lines[0].romanization, 'ni hao');
  assert.equal(parsed.lines[1].time, 3);
  const parsedYrc = lyrics.parse({
    lrc: { lyric: '[00:01.00]你好' },
    yrc: { lyric: '[1000,2000](1000,400,0)你(1400,500,0)好' }
  }, { wordTimed: true });
  assert.equal(parsedYrc.lines[0].words.length, 2);
  assert.equal(parsedYrc.lines[0].words[0].time, 1);
  assert.equal(parsedYrc.lines[0].words[1].endTime, 1.9);
  assert.equal(env.window.NiceNCM._lyricSession.activeIndex(parsed.lines, 3.5), 1);
  assert.ok(env.window.NiceNCM._lyricSession.progress(parsed.lines[0], 2, 3) > 0);
});

test('音乐会话驱动原生播放、暂停、进度、收藏与自动切歌', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk;
  const session = sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  const music = session.view;
  const first = songCopy(101), second = songCopy(102);
  await music.play(first, { queue: [first, second], source: 'playlist:9001' });
  assert.equal(String(music.player.getState().song.id), '101');
  assert.equal(music.player.getState().playback.status, 'playing');
  assert.equal(sdk.nowPlaying.getState().track.title, '第一首');
  assert.equal(sdk.nowPlaying.getState().track.author, '歌手甲');
  assert.equal(sdk.nowPlaying.getState().player.hasSong, true);
  assert.equal(sdk.nowPlaying.getState().player.isPaused, false);
  assert.ok(env.audio.plays.length >= 1);

  await music.player.pause();
  assert.equal(music.player.getState().playback.status, 'paused');
  assert.equal(sdk.nowPlaying.getState().player.isPaused, true);
  await music.player.resume();
  assert.equal(music.player.getState().playback.status, 'playing');

  await music.player.seek(12);
  await waitFor(() => music.player.getState().playback.current === 12, { message: 'seek progress' });
  await music.setVolume(0.35);
  await waitFor(() => music.player.getState().playback.volume === 0.35, { message: 'volume' });
  await music.library.setLiked(first, true);
  assert.equal(music.library.getState().likes.ids.has('101'), true);
  await music.library.setLiked(first, false);
  assert.equal(music.library.getState().likes.ids.has('101'), false);

  const playId = music.player.getState().playback.playId;
  env.emit('audioplayer.onEnd', playId, { code: -2 });
  await waitFor(() => String(music.player.getState().song?.id) === '102' &&
    music.player.getState().playback.status === 'playing', { message: 'auto advance' });
  assert.equal(music.player.getState().song.name, '第二首');
  assert.equal(sdk.nowPlaying.getState().track.title, '第二首');
  assert.ok(env.audio.stops.includes(playId));
  await session.dispose();
  assert.equal(sdk.nowPlaying.getState().track.title, '');
});

test('已启用 NowPlaying 时向本机服务推送播放器、歌曲、进度与歌词', async () => {
  const requests = [];
  const fetchNowPlaying = async (url, options) => {
    requests.push({ url, payload: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ ok: true, version: 1 }) };
  };
  const env = await boot({ fetchNowPlaying });
  const sdk = env.window.NiceNCM.sdk;
  assert.deepEqual(JSON.parse(JSON.stringify(sdk.settings.setNowPlaying({ webApi: true }))),
    { webApi: true, fileOutput: false, port: 9863 });
  await waitFor(() => requests.some(item => item.url.endsWith('/nicencm/configure')), { message: 'configure request' });
  await waitFor(() => sdk.nowPlaying.getState().transport.available === true, { message: 'transport available' });
  const session = sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  try {
    await session.view.play(songCopy(101));
    await waitFor(() => requests.some(item => item.url.endsWith('/nicencm/publish')), { message: 'publish request' });
    const publish = requests.filter(item => item.url.endsWith('/nicencm/publish')).at(-1).payload;
    const combined = JSON.parse(publish.combined);
    assert.equal(combined.track.title, '第一首');
    assert.equal(combined.player.hasSong, true);
    assert.equal(typeof JSON.parse(publish.progress).progress, 'number');
    assert.equal(JSON.parse(publish.lyric).title, '第一首');
    assert.ok(env.storageMap.values.get('nicencm.settings.v1').includes('"webApi":true'));
    env.window.__NiceNCMBridgePort = 54321;
    assert.deepEqual(JSON.parse(JSON.stringify(sdk.settings.setNowPlaying({ webApi: true, port: 19863 }))),
      { webApi: true, fileOutput: false, port: 19863 });
    assert.throws(() => sdk.settings.setNowPlaying({ port: 80 }), { name: 'RangeError' });
    await waitFor(() => requests.some(item => item.url === 'http://127.0.0.1:54321/nicencm/configure' && item.payload.port === 19863), { message: 'dynamic bridge port + custom NowPlaying port' });
  } finally {
    await session.dispose();
  }
  const count = requests.length;
  sdk.settings.setNowPlaying({ webApi: false });
  await waitFor(() => requests.slice(count).some(item =>
    item.url.endsWith('/nicencm/configure') && item.payload.webApi === false &&
    item.payload.fileOutput === false), { message: 'disable request' });
  assert.equal(sdk.nowPlaying.getState().transport.enabled, false);
});

function historyEvents(env) {
  return env.calls.filter(call => call.name === 'app.statisV2').map(({ args }) => {
    assert.equal(args[0], 'dawn');
    assert.equal(args[1].length, 1);
    const [event] = args[1];
    assert.match(event.time, /^\d{10}$/);
    return { action: event.action, ...JSON.parse(event.data) };
  });
}

test('独立主题按客户端协议初始化并提交每次播放的开始、实际时长和结束原因', async () => {
  const env = await boot({ settings: {} });
  const app = env.window.NiceNCM;
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const session = app.sdk.player.createSession();
  const channel = env.window.channel, call = channel.call;
  channel.call = (name, callback, args) => {
    if (name === 'audioplayer.getPlayedTime') {
      callback({ result: true, playedTime: 21.7, playedAudioTime: 23.8 });
      return;
    }
    return call(name, callback, args);
  };
  try {
    await session.play(songCopy(101), { queue: [songCopy(101), songCopy(102)], source: 'playlist:9001' });
    await waitFor(() => historyEvents(env).length === 1);
    const first = historyEvents(env)[0];
    assert.equal(first.action, '_plv');
    assert.equal(first.id, '101');
    assert.equal(first.resource_time, 180);
    assert.equal(first.bitrate, 320);
    assert.equal(first.sourcetype, 'list');
    assert.equal(first.sourceId, '9001');
    await session.pause();
    await session.resume();
    await session.next();
    const id = app.sdk.playback.getState().playId;
    env.emit('audioplayer.onEnd', id, { code: '0' });
    env.emit('audioplayer.onEnd', id, { code: '0' });
    await session.stop();
    const events = historyEvents(env);
    assert.deepEqual(events.map(e => [e.action, e.id, e.end, e.time, e.realtime]), [
      ['_plv', '101', undefined, undefined, undefined], ['_pld', '101', 'ui', 24, 22],
      ['_plv', '102', undefined, undefined, undefined], ['_pld', '102', 'playend', 24, 22]
    ]);
    assert.deepEqual(env.calls.filter(c => ['app.initUrls', 'app.login', 'app.setCustomInfo', 'app.statisV2'].includes(c.name))
      .map(c => c.name), ['app.initUrls', 'app.login', 'app.setCustomInfo', ...Array(4).fill('app.statisV2')]);
    assert.equal(env.calls.find(c => c.name === 'app.login').args[0].userid, '42');
    assert.ok(!env.calls.some(c => c.name === 'browser.getCookies' || c.args[0]?.url?.includes('/feedback/weblog')));
  } finally {
    await session.dispose();
  }
});

test('播放句柄已释放或页面卸载时只累计有效收听，暂停、缓冲和拖动不虚增时长', async () => {
  let now = 0;
  const env = await boot({ settings: {}, playbackClock: { now: () => now } });
  const player = env.window.NiceNCM.sdk.playback;
  const { playId } = await player.play(101, { source: 'search:private keyword', startPosition: 30 });
  now += 5000;
  await player.pause();
  now += 30000;
  await player.resume();
  env.emit('audioplayer.onBuffering', playId, 1);
  now += 15000;
  env.emit('audioplayer.onBuffering', playId, 0);
  env.emit('audioplayer.onSeek', playId, '', 0, 175);
  now += 4000;
  env.emit('audioplayer.onEnd', playId, { code: 0 });
  await player.stop();
  const events = historyEvents(env);
  assert.equal(events.length, 2);
  assert.equal(events[1].time, 9);
  assert.equal(events[1].realtime, 9);
  assert.ok(!JSON.stringify(events).includes('private keyword'));
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  await session.view.play(songCopy(102));
  now += 41000;
  const calls = [], channel = env.window.channel, call = channel.call;
  channel.call = (name, callback, args) => {
    calls.push(name);
    return call(name, callback, args);
  };
  env.window.dispatchEvent({ type: 'pagehide' });
  assert.ok(calls.includes('app.statisV2'));
  await session.dispose();
  assert.equal(historyEvents(env).at(-1).time, 41);
  assert.ok(!calls.includes('audioplayer.getPlayedTime'));
});

test('关闭上报、匿名会话和试听不提交历史，切换账号后不结算旧账号时长', async () => {
  const fallback = createApi();
  let user = null, trial = false;
  const env = await boot({ settings: {}, api: async (path, params) => {
    if (path === '/api/w/nuser/account/get')
      return { code: 200, profile: user ? { userId: user } : null, account: { id: user || 900 } };
    const result = await fallback(path, params);
    if (trial && result.data?.[0]?.url) result.data[0].freeTrialInfo = { start: 0, end: 30 };
    return result;
  } });
  const sdk = env.window.NiceNCM.sdk;
  async function play() {
    const { playId } = await sdk.playback.play(101);
    env.emit('audioplayer.onEnd', playId, { code: 0, playedTime: 60 });
    await sdk.playback.stop();
  }
  await play();
  user = 42;
  trial = true;
  await play();
  trial = false;
  sdk.settings.setPlayback({ reportPlayback: false });
  await play();
  assert.deepEqual(historyEvents(env), []);
  sdk.settings.setPlayback({ reportPlayback: true });
  const { playId } = await sdk.playback.play(101);
  user = 43;
  await sdk.account.getCurrent();
  env.emit('audioplayer.onEnd', playId, { code: 0, playedTime: 60 });
  await sdk.playback.stop();
  assert.deepEqual(historyEvents(env).map(e => e.action), ['_plv']);
});

test('原生统计初始化失败不影响播放，下一首重试，关闭上报可阻止迟到的结束事件', async () => {
  const env = await boot({ settings: {} });
  const app = env.window.NiceNCM;
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const channel = env.window.channel, call = channel.call;
  let initializations = 0, finish;
  channel.call = (name, callback, args) => {
    if (name === 'app.initUrls' && ++initializations === 1) return callback(false);
    if (name === 'audioplayer.getPlayedTime') { finish = callback; return; }
    return call(name, callback, args);
  };
  const { playback, settings } = app.sdk;
  assert.equal((await playback.play(101)).status, 'playing');
  await env.settle();
  assert.deepEqual(historyEvents(env), []);
  const { playId } = await playback.play(102);
  await waitFor(() => historyEvents(env).length);
  assert.equal(initializations, 2);
  env.emit('audioplayer.onEnd', playId, { code: 0 });
  settings.setPlayback({ reportPlayback: false });
  finish({ result: true, playedTime: 45 });
  await playback.stop();
  assert.deepEqual(historyEvents(env).map(e => [e.id, e.action]), [['102', '_plv']]);
});

test('返回原版时慢存储和系统媒体不阻塞重载，迟到回调不会再次切换', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const channel = env.window.channel, call = channel.call;
  let saved, media, switched = 0;
  const stages = [];
  app._postDiagnostic = name => stages.push(name);
  channel.call = function (name, callback, args) {
    if (name === 'storage.execsql') {
      const [id, sql] = args;
      const done = () => env.emit('storage.onexecsqldone', id, 0, []);
      if (sql.startsWith('INSERT OR REPLACE INTO nicencm_player_session_v1')) saved = { sql, done };
      else queueMicrotask(done);
      return;
    }
    if (name === 'player.setInfo' && !media) { media = callback; return; }
    return call(name, callback, args);
  };
  const session = app.sdk.music.createSession();
  await session.view.initialized;
  await session.view.play(songCopy(101));
  const playId = session.view.player.getState().playback.playId;
  env.emit('audioplayer.onPlayProgress', playId, 45.21);
  const timeout = env.window.setTimeout;
  env.window.setTimeout = (fn, ms) => timeout(fn, [1200, 350].includes(ms) ? 15 : ms);
  const leave = () => session.view.leave(() => { switched++; }, { switching: true });
  const job = leave();
  assert.equal(job, leave());
  await waitFor(() => switched);
  await job;
  assert.match(saved.sql, /"position":45.21/);
  assert.deepEqual(env.audio.stops, [playId]);
  assert.ok(stages.includes('frontend.leave.save'));
  assert.ok(stages.includes('frontend.leave.media'));
  saved.done();
  media({});
  await env.settle();
  assert.equal(switched, 1);
  await session.dispose();
});

test('返回原版可通过同一播放句柄的结束通知确认停止，历史上报卡住不阻塞切换', async () => {
  const env = await boot({ settings: { playback: { reportPlayback: true } }, cookies: { MUSIC_U: 'test' } });
  const channel = env.window.channel, call = channel.call;
  let stopped, history, switched = false;
  channel.call = function (name, callback, args) {
    if (name === 'audioplayer.stop') { stopped = args[0]; return; }
    if (name === 'audioplayer.getPlayedTime') { history = callback; return; }
    return call(name, callback, args);
  };
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  await session.view.play(songCopy(101), { queue: [songCopy(101), songCopy(102)] });
  const job = session.view.leave(() => { switched = true; }, { switching: true });
  await waitFor(() => stopped);
  env.emit('audioplayer.onEnd', 'stale', { code: -1 });
  await env.settle();
  assert.equal(switched, false);
  assert.equal(history, undefined);
  await session.view.player.next();
  assert.equal(env.audio.plays.length, 1);
  env.emit('audioplayer.onEnd', stopped, { code: -1 });
  await waitFor(() => switched, { timeout: 900 });
  await job;
  history({ result: true, playedTime: 0 });
  await session.dispose();
});

test('返回原版未确认停止时允许重试，旧的停止回调不会触发重载', async () => {
  const env = await boot();
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  await session.view.play(songCopy(101));
  const channel = env.window.channel, call = channel.call;
  const playId = session.view.player.getState().playback.playId;
  let late, switched = 0, failure;
  channel.call = function (name, callback, args) {
    if (name === 'audioplayer.stop' && !late) { late = callback; return; }
    return call(name, callback, args);
  };
  const leave = () => session.view.leave(() => { switched++; }, { switching: true });
  const job = leave().catch(error => { failure = error; });
  await waitFor(() => failure, { timeout: 2500 });
  await job;
  assert.equal(failure.code, 'TIMEOUT');
  assert.equal(switched, 0);
  assert.equal(session.view.player.getState().playback.playId, playId);
  await leave();
  late({});
  await env.settle();
  assert.deepEqual(env.audio.stops, [playId]);
  assert.equal(switched, 1);
  await session.dispose();
});

test('原版重载未离开文档时只补一次导航，正常 pagehide 取消兜底', async () => {
  for (const mode of ['normal', 'fallback', 'ignored']) {
    const env = await boot();
    const app = env.window.NiceNCM;
    app._entry = { active: true };
    const timeout = env.window.setTimeout;
    env.window.setTimeout = (fn, ms) => timeout(fn, ms === 2500 ? 10 : ms);
    let replaceCount = 0, done = false, failure;
    env.window.location.replace = url => {
      assert.match(url, /^orpheus:\/\/orpheus\/pub\/app\.html\?nicencm-reload=\d+$/);
      ++replaceCount;
      if (mode === 'fallback') env.window.dispatchEvent({ type: 'pagehide' });
    };
    const job = app.ui.setMode('original').catch(error => { failure = error; }).finally(() => { done = true; });
    if (mode === 'normal') env.window.dispatchEvent({ type: 'pagehide' });
    await waitFor(() => done);
    await job;
    await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(env.metrics.reloads, 1);
    assert.equal(env.storageMap.getItem('NiceNCM.frontend'), 'original');
    assert.equal(replaceCount, mode === 'normal' ? 0 : 1);
    if (mode === 'ignored') assert.match(failure.message, /未响应/);
    else assert.equal(failure, undefined);
  }
});

test('原版切至 Spotify 等待当前播放停止，重复切换和旧曲结束不会提前刷新', async () => {
  const env = await boot();
  env.storageMap.setItem('nicencm.nativeStartup.v1', JSON.stringify({
    version: 1, storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  }));
  const { channel, NiceNCM: { ui } } = env.window;
  channel.registerCall('audioplayer.onEnd', () => {});
  channel.call('audioplayer.play', () => {}, ['current', 'request']);
  const calls = [], call = channel.call;
  channel.call = (name, callback, args) => {
    if (name === 'audioplayer.stop') { calls.push(args[0]); return; }
    return call(name, callback, args);
  };
  const switching = ui.setMode('spotify');
  assert.equal(ui.setMode('spotify'), switching);
  assert.deepEqual(calls, ['current']);
  env.emit('audioplayer.onEnd', 'previous', { code: -1 });
  await env.settle();
  assert.equal(env.metrics.reloads, 0);
  assert.equal(env.storageMap.getItem('NiceNCM.frontend'), null);
  env.emit('audioplayer.onEnd', 'current', { code: -1 });
  await switching;
  assert.equal(env.metrics.reloads, 1);
  assert.equal(env.storageMap.getItem('NiceNCM.frontend'), 'spotify');
});

test('原版停止超时保留原界面，重试收到停止回调后才切换', async () => {
  const env = await boot();
  env.storageMap.setItem('nicencm.nativeStartup.v1', JSON.stringify({
    version: 1, storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  }));
  const { channel, NiceNCM: { ui }, setTimeout: schedule } = env.window;
  channel.registerCall('audioplayer.onPlayState', () => {});
  env.emit('audioplayer.onPlayState', 'handle', 'request', 1);
  const call = channel.call;
  channel.call = (name, ...args) => name === 'audioplayer.stop' ? undefined : call(name, ...args);
  env.window.setTimeout = (fn, ms) => ms === 1500 ? setTimeout(fn, 1) : schedule(fn, ms);
  await assert.rejects(ui.setMode('spotify'), /停止超时/);
  assert.equal(env.metrics.reloads, 0);
  assert.equal(env.storageMap.getItem('NiceNCM.frontend'), null);
  await env.settle();
  assert.equal(env.calls.some(c => c.name === 'winhelper.setNativeWindowShow'), false);
  channel.call = call;
  await ui.setMode('spotify');
  assert.deepEqual(env.audio.stops, ['handle']);
  assert.equal(env.metrics.reloads, 1);
  await env.settle();
  assert.deepEqual(env.calls.filter(c => c.name === 'winhelper.setNativeWindowShow').map(c => JSON.parse(JSON.stringify(c.args))), [['desktop_lyrics', false, {}]]);
});

test('界面切换先确认已捕获原生启动配置，缺配置时不会卡在接管模式', async () => {
  const env = await boot();
  const ui = env.window.NiceNCM.ui;
  assert.equal(ui.mode, 'original');
  assert.throws(() => ui.setMode('spotify'), /启动配置/);
  assert.equal(env.metrics.reloads, 0);
  assert.equal(env.storageMap.getItem('NiceNCM.frontend'), null);

  env.storageMap.setItem('nicencm.nativeStartup.v1', JSON.stringify({
    version: 1, storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  }));
  ui.setMode('spotify');
  assert.equal(env.storageMap.getItem('NiceNCM.frontend'), 'spotify');
  assert.equal(env.metrics.reloads, 1);
  await env.settle();
  assert.deepEqual(env.calls.filter(c => c.name === 'winhelper.setNativeWindowShow').map(c => JSON.parse(JSON.stringify(c.args))), [['desktop_lyrics', false, {}]]);

  const missing = createSdkEnvironment({
    api: createApi(),
    storage: { 'NiceNCM.frontend': 'spotify' }
  });
  await missing.window.NiceNCM.start();
  assert.equal(missing.window.NiceNCM.ui.mode, 'original');
  assert.match(missing.window.NiceNCM.ui.lastError, /启动配置/);
  assert.equal(missing.storageMap.getItem('NiceNCM.frontend'), 'original');
  assert.equal(missing.storageMap.getItem('NiceNCM.mountPending'), null);
});

test('主题设置会解析清单字段、合并默认值并校验写入', async () => {
  const env = await boot();
  const settings = env.window.NiceNCM.sdk.themeSettings.create('spotify-test', {
    source: { type: 'select', label: '歌词', default: 'translation',
      options: { translation: '翻译', original: '原文' } },
    size: { type: 'range', label: '字号', default: 100, min: 70, max: 160, step: 5 },
    auto: { type: 'boolean', label: '自动滚动', default: true },
    ignored: { type: 'unknown', label: '忽略' }
  });
  assert.deepEqual(Object.keys(settings.fields), ['source', 'size', 'auto']);
  assert.deepEqual(JSON.parse(JSON.stringify(settings.get())), { source: 'translation', size: 100, auto: true });
  const seen = [];
  const release = settings.subscribe(values => seen.push(values.size));
  settings.set('size', 125);
  assert.equal(settings.get().size, 125);
  assert.deepEqual(seen, [125]);
  assert.throws(() => settings.set('size', 222), /无效的主题设置/);
  assert.throws(() => settings.set('missing', true), /无效的主题设置/);
  release();
});

test('队列拖动保留正在播放的歌曲，随机模式下只调整临时顺序', async () => {
  const env = await boot({ api: createApi() });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { player, play, initialized } = session.view;
  await initialized;
  const queue = [101,102,103].map(id => songCopy(id));
  await play(queue[0], { queue });
  const ids = () => Array.from(player.getState().queue, song => Number(song.id));
  const song = player.getState().song;
  player.moveQueue(2,1);
  assert.deepEqual(ids(), [101,103,102]);
  assert.equal(player.getState().song, song);
  assert.throws(() => player.moveQueue(0,3), /Invalid queue index/);
  player.setShuffle(true);
  player.moveQueue(1,2);
  player.setShuffle(false);
  assert.deepEqual(ids(), [101,103,102]);
  await player.next();
  assert.equal(Number(player.getState().song.id), 103);
  await session.dispose();
});

test('错误的播放参数不会打乱原队列、待播歌曲或动态续接', async () => {
  const env = await boot();
  const player = env.window.NiceNCM.sdk.player.createSession();
  await player.play(songCopy(101), { queue: [songCopy(101)], source: 'roaming', loadMore: async () => [songCopy(103)] });
  player.insertNext(songCopy(102));
  const before = player.getState(), revision = player.getRevision();
  for (const options of [
    {queue:[songCopy(103), {id:0}], source:'other', shuffle:true},
    {queue:{}, source:'other'},
    {queue:[songCopy(103)], startPosition:Infinity},
    {queue:[songCopy(103)], startPosition:-1}
  ]) await assert.rejects(player.play(songCopy(103), options));
  assert.equal(player.getState().queue, before.queue);
  assert.equal(player.getState().source, 'roaming');
  assert.equal(player.getState().dynamic, true);
  assert.equal(player.getRevision(), revision);
  assert.equal((await player.next()).song.id, 102);
  assert.equal((await player.next()).song.id, 103);
  await player.dispose();
});

test('手动点播插入的下一首后继续前进，切歌失败保留下一首优先级', async () => {
  const env = await boot();
  const player = env.window.NiceNCM.sdk.player.createSession();
  await player.play(songCopy(101), { queue: [songCopy(101), songCopy(102)] });
  player.setRepeatOne(true);
  player.insertNext(songCopy(103));
  const channel = env.window.channel, call = channel.call;
  channel.call = (name, cb, args) => name === 'audioplayer.stop' ? cb({ code: 1 }) : call(name, cb, args);
  await assert.rejects(player.next(), { code: 'STOP_FAILED' });
  channel.call = call;
  assert.equal((await player.next({ ended: true })).song.id, 103);
  await player.play(songCopy(101));
  player.insertNext(songCopy(103));
  await player.play(songCopy(103));
  assert.equal((await player.next()).song.id, 102);
  await player.dispose();
});

test('在线歌单搜索分页独立于歌单内筛选，不把歌单加入播放队列', async () => {
  const fallback = createApi();
  const env = await boot({ api: (path, params) => {
    if (path !== '/api/cloudsearch/pc') return fallback(path, params);
    assert.equal(params.type, '1000');
    assert.equal(params.s, '晴天');
    const id = Number(params.offset) + 81;
    return { code: 200, result: { playlistCount: 2, playlists: [{ id, name: '歌单' + id }] } };
  } });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { library, player } = session.view;
  await session.view.initialized;
  await library.open('playlistCatalog', '晴天');
  assert.equal(library.getState().playlistCatalog.more, true);
  await library.load('playlistCatalog', '晴天', true);
  const page = library.getState().playlistCatalog;
  assert.deepEqual(Array.from(page.items, item => item.id), [81, 82]);
  assert.equal(page.more, false);
  assert.equal(library.getState().playlistSearch.items.length, 0);
  assert.equal(player.getState().queue.length, 0);
  await session.dispose();
});

test('最近播放只保存确认播放的曲目，去重、限量、隔离账号并支持清空', async () => {
  const { window, storageMap } = await boot();
  const recent = owner => window.NiceNCM._recentTracks(storageMap, owner);
  const tracks = recent(42);
  function record(id, playId, status = 'playing') {
    return tracks.record({ song: { id, name: '歌曲' + id, url: 'private' }, playback: { status, playId, songId: String(id) } });
  }
  assert.equal(record(1,'a','paused'), false);
  assert.equal(record(1,'a','error'), false);
  for (let i = 1; i <= 101; ++i) record(i, 'id' + i);
  record(4, 'again');
  assert.equal(record(4, 'again'), false);
  const saved = recent(42).list();
  assert.equal(saved.length, 100);
  assert.equal(saved[0].id, '4');
  assert.equal(saved[0].url, undefined);
  assert.equal(saved[1].id, '101');
  assert.equal(saved.some(song => song.id === '1'), false);
  assert.equal(recent('guest').list().length, 0);
  tracks.clear();
  assert.equal(record(4, 'again'), false);
  assert.equal(recent(42).list().length, 0);
});

test('自然结束后返回原版无需再次等待已结束的播放句柄', async () => {
  const env = await boot();
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  await session.view.play(songCopy(101));
  const id = session.view.player.getState().playback.playId;
  env.emit('audioplayer.onEnd', id, { code: 0 });
  assert.equal(session.view.player.getState().playback.status, 'ended');
  let switched = 0;
  await session.view.leave(() => switched++, { switching: true });
  assert.equal(switched, 1);
  assert.equal(env.audio.stops.length, 0);
  await session.dispose();
});

test('原版重载直接抛错时立即使用备用导航，并发切换只导航一次', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = { active: true };
  let replaces = 0;
  env.window.location.reload = () => { throw new Error('reload failed'); };
  env.window.location.replace = () => { ++replaces; };
  const first = app.ui.setMode('original');
  assert.equal(first, app.ui.setMode('original'));
  assert.equal(replaces, 1);
  env.window.dispatchEvent({ type: 'pagehide' });
  await first;
});

test('听歌报告按本地午夜拆分，暂停、缓冲和跳转不虚增时长，按账号保存', async () => {
  const {window} = await boot();
  const records = new Map();
  const store = {
    getItem: k => records.get(k) ?? null, setItem: (k,v) => records.set(k,v),
    key: i => Array.from(records.keys())[i], get length() { return records.size; }, removeItem: k => records.delete(k)
  };
  let now = new Date(2026,10,30,23,59,55).getTime();
  const open = owner => window.NiceNCM._listening.create(store,owner,() => now);
  const history = open("42");
  const song = { id:101, name:"晚风", ar:[{ name:"歌手甲" }, { name:"歌手乙" }] };
  const send = patch => history.update({ song, playback: { playId:"a", songId:"101", status:"playing", ...patch } });
  send();
  now += 10000; send({ current:180, seekVersion:1 });
  now += 2000; send({ buffering:true });
  now += 5000; send({ status:"paused" });
  now += 9000; send();
  now += 3000; history.update(null);
  assert.equal(open("42").month(2026,10).days[29],5000);
  const dec = open("42").month(2026,11,1);
  assert.equal(dec.ms,10000);
  assert.equal(dec.tracks.length,1);
  assert.equal(dec.artists.length,2);
  assert.equal(open("42").month(2026,11,2).ms,0);
  assert.equal(open("7").month(2026,11).ms,0);
  store.setItem("nicencm.listening.v1.7.2026-12-01","[]");
  history.clear();
  assert.equal(history.month(2026,11).ms,0);
  assert.equal(records.size,1);
});

test('听歌报告合并重复播放，不保存本地路径，长时间休眠不计入时长', async () => {
  const {window} = await boot();
  let now = new Date(2026,10,1,11).getTime(), saved;
  const history = window.NiceNCM._listening.create({getItem: () => null,setItem: (_,v) => { saved = v; }}, "guest", () => now);
  const play = id => history.update({song:{ id:"local:private", localPath:"private", name:"歌曲" },
    playback:{playId:id,status:"playing",songId:"local:private"}});
  play("a"); now += 3000; play("b"); now += 8000; play("b");
  now += 3600000; history.update(null);
  assert.equal(history.month(2026,10).ms,11000);
  assert.equal(history.month(2026,10).tracks.length,1);
  assert.ok(!saved.includes("private"));
});

test('听歌报告 2.0 按自然周、跨年午夜和小时分配时长，暂停恢复不重复计次', async () => {
  const { window } = await boot();
  const start = +new Date(2026,11,31,23,59,57);
  let now = start;
  const saved = new Map();
  const storage = {
    getItem:key => saved.get(key) ?? null, setItem:(key,value)=>saved.set(key,value),
    key:i=>Array.from(saved.keys())[i], get length(){return saved.size;}
  };
  const open = () => window.NiceNCM._listening.create(storage,42,()=>now);
  const stats = open();
  const play = playId => stats.update({song:{id:1,name:'歌',ar:[{name:'歌手'}]},
    playback:{playId,status:'playing',songId:'1'}});
  play('one');
  now += 8000; stats.update(null);
  now += 6000; play('one');
  now += 4000; play('two');
  now += 5000; stats.update(null);
  const week = open().period('week',new Date(now));
  assert.equal(week.dates[0],'2026-12-28');
  assert.equal(week.dates[6],'2027-01-03');
  assert.equal(week.hours[23],3000);
  assert.equal(week.hours[0],14000);
  assert.equal(week.tracks[0].plays,2);
  assert.equal(week.tracks[0].ms,17000);
  assert.equal(open().period('year',new Date(now)).months[0],14000);
  assert.equal(open().period('year',new Date(start)).months[11],3000);
  assert.equal(open().period('week',new Date(now),5).tracks[0].plays,1);
  const history = open().history();
  assert.equal(history.longest,2);
  assert.equal(history.first.first,start);
  assert.equal(history.ms,17000);
  assert.equal(history.tracks.get('1').plays,2);
});

test('旧版时长不虚构分时与次数，去年的今天、连续天数和闰年正确', async () => {
  const { window } = await boot();
  const keys = ['2023-02-28','2024-02-26','2024-02-28'].map(d=>'nicencm.listening.v1.42.'+d);
  const old = JSON.stringify([{ id:'1', name:'旧歌', artists:[], ms:120000 }]);
  const storage = { length:keys.length, key:i=>keys[i], getItem:key=>keys.includes(key)?old:null };
  let today = new Date(2024,1,28);
  const stats = window.NiceNCM._listening.create(storage,42,()=>+today);
  const data = stats.period('year',today);
  assert.equal(data.days.length,366);
  assert.equal(data.untimed,240000);
  assert.equal(data.tracks[0].legacy,true);
  assert.equal(data.hours.reduce((x,y)=>x+y),0);
  assert.equal(stats.history().longest,1);
  assert.equal(stats.history().memories[0].name,'旧歌');
  assert.equal(stats.history().first.first,null);
  today = new Date(2024,1,29);
  assert.equal(stats.history().memories.length,0);
});

test('歌曲评论按热度、时间游标和楼层独立分页，点赞与取消点赞指定当前评论', async () => {
  const calls = [];
  const fallback = createApi();
  const env = await boot({api:(path,params) => {
    if (!path.includes('comment')) return fallback(path,params);
    calls.push({path,params});
    const comment = {commentId:102,content:"正文",user:{nickname:"甲",avatarUrl:"http://p1.music.126.net/test"},
      likedCount:5,liked:true,time:456,ipLocation:{location:"浙江"},showFloorComment:{replyCount:3}};
    if (path==='/api/v2/resource/comments') return {code:200,data:{comments:[comment],totalCount:44,hasMore:true,cursor:"12345"}};
    if (path==='/api/resource/comment/floor/get') return {code:200,data:{comments:[{...comment,commentId:103,beReplied:[{user:{nickname:"乙"}}]}],time:678,hasMore:true}};
    if (path==='/api/v1/comment/like' || path==='/api/v1/comment/unlike') return {code:200};
    throw Error(path);
  }});
  const comments = env.window.NiceNCM.sdk.comments;
  const hot = await comments.getHot(101);
  assert.equal(hot.total,44);
  assert.equal(hot.items[0].location,"浙江");
  assert.equal(hot.items[0].avatar,"https://p1.music.126.net/test");
  assert.equal(hot.items[0].replies,3);
  assert.equal(hot.items[0].liked,true);
  await comments.getHot(101,hot.next);
  const latest = await comments.getLatest(101);
  await comments.getLatest(101,latest.next);
  const replies = await comments.getReplies(101,102);
  assert.equal(replies.items[0].target,"乙");
  await comments.getReplies(101,102,replies.next);
  await comments.setLiked(101,103,true);
  await comments.setLiked(101,103,false);
  assert.ok(calls.every(c=>c.params.threadId==='R_SO_4_101'));
  assert.deepEqual(calls.slice(0,4).map(c=>[c.params.sortType,c.params.pageNo,c.params.cursor]),
    [['2','1','normalHot#0'],['2','2','normalHot#20'],['3','1','0'],['3','2','12345']]);
  assert.deepEqual(calls.slice(4,6).map(c=>[c.params.parentCommentId,c.params.time]),[['102','-1'],['102','678']]);
  assert.deepEqual(calls.slice(6).map(c=>[c.path,c.params.commentId]),[['/api/v1/comment/like','103'],['/api/v1/comment/unlike','103']]);
  await assert.rejects(comments.getHot('local:123'),/无效/);
  await assert.rejects(comments.setLiked(101,'bad',true),/无效/);
  await assert.rejects(comments.getLatest(101,{limit:999}),/无效/);
  assert.equal(calls.length,8);
});

test('歌曲评论无下一页时结束加载，登录错误传递给界面', async () => {
  const fallback=createApi();
  const env=await boot({api:(path,params)=>{
    if(path==='/api/v2/resource/comments') return {code:200,data:{comments:[],hasMore:true}};
    if(path==='/api/v1/comment/like') return {code:301};
    return fallback(path,params);
  }});
  const api=env.window.NiceNCM.sdk.comments;
  assert.equal((await api.getLatest(101)).next,null);
  await assert.rejects(api.setLiked(101,102,true),err=>err.code===301);
});

test('发表、回复与删除使用相应歌曲及评论 ID，关闭隐式重试，保留作者身份', async () => {
  const writes=[], fallback=createApi();
  const env=await boot({api:(path,params)=>{
    if (!path.startsWith('/api/resource/comments/')) return fallback(path,params);
    writes.push([path,params.threadId,params.commentId,params.content]);
    return path.endsWith('/add') ? {code:200,comment:{commentId:55,user:{userId:42,nickname:'甲'},content:params.content}} : {code:200};
  }});
  const api=env.window.NiceNCM.sdk.comments;
  const posted=await api.send(101,'  文本 & 换行\n第二行  ');
  assert.equal(posted.id,'55');
  assert.equal(posted.userId,'42');
  assert.equal(await api.reply(101,55,'回复'),null);
  assert.equal(await api.remove(101,'55'),true);
  assert.deepEqual(writes,[
    ['/api/resource/comments/add','R_SO_4_101',undefined,'文本 & 换行\n第二行'],
    ['/api/resource/comments/reply','R_SO_4_101','55','回复'],
    ['/api/resource/comments/delete','R_SO_4_101','55',undefined]
  ]);
  const requests=env.calls.filter(call=>call.name==='network.fetch' && call.args[0].url.includes('/resource/comments/'));
  assert.equal(requests.length,3);
  assert.ok(requests.every(call=>call.args[0].retryCount===0));
  await assert.rejects(api.send(101,'   '),/不能为空/);
  await assert.rejects(api.reply(101,'bad','回复'),/无效/);
  await assert.rejects(api.remove('local:1',55),/无效/);
  assert.equal(writes.length,3);
});

test('音乐网盘按原始条数翻页，文件搜索与排序独立于播放队列', async () => {
  const fallback = createApi();
  const env = await boot({ api: (path, params) => {
    if (path !== '/api/v1/cloud/get') return fallback(path, params);
    assert.equal(params.limit,'100');
    if (params.offset === '0') return {code:200, count:3, size:'1024', maxSize:2048, data:[
      {songId:101, simpleSong:songCopy(101), fileName:'first.mp3', bitrate:320000, fileSize:20}, {id:1}
    ]};
    assert.equal(params.offset,'2');
    return {code:200,count:3,data:[{songId:102, artist:'歌手乙', album:'夏天',fileName:'Last.flac',fileSize:30}]};
  } });
  const sdk=env.window.NiceNCM.sdk;
  const session=sdk.music.createSession({persist:false});
  const {library,play,player}=session.view;
  await session.view.initialized;
  await library.load('cloud');
  const first=library.getState().cloud;
  assert.equal(first.items.length,1);
  assert.equal(first.items[0].cloud.bitrate,320);
  await play(first.items[0],{queue:first.items,source:first.source});
  await library.load('cloud','cloud',true);
  const page=library.getState().cloud;
  assert.equal(page.meta.used,1024);
  assert.equal(page.more,false);
  assert.equal(sdk.cloud.select(page.items,'乙 夏天 LAST.flac')[0].name,'Last');
  assert.equal(sdk.cloud.select(page.items,'','size')[0].id,'102');
  assert.equal(page.items[0].id,'101');
  assert.equal(player.getState().queue.length,1);
  await player.next();
  assert.equal(String(player.getState().song.id),'102');
  assert.equal(player.getState().dynamic,false);
  await session.dispose();
});

test('音乐网盘未登录时不请求，登录后翻页失败保留列表并可重试', async () => {
  const fallback=createApi();
  let loggedIn=false, calls=0;
  const env=await boot({api:(path,params)=>{
    if (path==='/api/w/nuser/account/get' && !loggedIn) return {code:200,profile:null,account:null};
    if (path!=='/api/v1/cloud/get') return fallback(path,params);
    calls++;
    if (calls===2) return {code:200,data:[],hasMore:true};
    return {code:200,data:[{songId:100+calls}],count:2};
  }});
  const session=env.window.NiceNCM.sdk.music.createSession({persist:false});
  const {library}=session.view;
  await session.view.initialized;
  await library.load('cloud');
  assert.ok(library.getState().cloud.error);
  assert.equal(calls,0);
  loggedIn=true;
  await library.refresh();
  await library.load('cloud');
  await library.load('cloud','cloud',true);
  const failed=library.getState().cloud;
  assert.ok(failed.error);
  assert.equal(failed.offset,1);
  assert.equal(failed.items.length,1);
  await library.load('cloud','cloud',true);
  assert.equal(library.getState().cloud.items.length,2);
  loggedIn=false;
  await library.refresh();
  assert.equal(library.getState().cloud.items.length,0);
  await session.dispose();
});

test('首页续播使用上次的暂停位置和队列，播放结束后不再保留断点', async () => {
  const env = await boot();
  const player = env.window.NiceNCM.sdk.player.createSession();
  try {
    player.restoreState({version:1, queue:[songCopy(101),songCopy(102)], songId:'102', position:37, source:'playlist:9001'});
    assert.equal(player.getState().playback.current,37);
    assert.equal(env.audio.plays.length,0);
    await player.resume();
    assert.equal(env.audio.seeks.at(-1)[2],37);
    assert.equal(player.getState().queue.length,2);
    assert.equal(String(player.getState().song.id),'102');
    env.emit('audioplayer.onEnd',player.getState().playback.playId,{code:0});
    assert.equal(player.exportState().position,0);
  } finally { player.dispose(); }
});

test('Spotify 和 Apple Music 共享会话点歌、切歌与续播优先 Hi-Res，缺失时取无损并复用实际音源', async () => {
  const fallback = createApi(), requests = [];
  const env = await boot({ async api(path, params) {
    const response = await fallback(path, params);
    if (path !== '/api/song/enhance/player/url/v1') return response;
    const audio = response.data[0], id = Number(audio.id);
    requests.push([id, params.level]);
    if (id === 102 && params.level === 'hires') return {code:200,data:[{code:404,url:null}]};
    audio.level = id === 103 ? 'lossless' : params.level;
    audio.url = 'https://cdn.example.test/' + audio.level + '/' + id;
    return response;
  }});
  const session = env.window.NiceNCM.sdk.music.createSession({persist:false});
  try {
    await session.view.initialized;
    const {play,player} = session.view;
    const queue = [101,102,103].map(id => songCopy(id));
    const loaded = () => env.audio.loaded.get(player.getState().playback.playId);
    await play(queue[0],{queue});
    assert.equal(loaded().level,'hires');
    await player.next();
    assert.equal(loaded().level,'lossless');
    assert.match(loaded().musicurl,/lossless\/102$/);
    await player.next();
    assert.equal(loaded().level,'lossless');
    await player.previous();
    assert.equal(loaded().level,'lossless');
    assert.deepEqual(requests,[[101,'hires'],[102,'hires'],[102,'lossless'],[103,'hires']]);
    await play(queue[0],{level:'exhigh'});
    assert.equal(loaded().level,'exhigh');
    await player.stop();
    env.window.NiceNCM.sdk.audioCache.clearMemory();
    env.window.NiceNCM.sdk.player.getActiveSession().restoreState({version:1, queue, songId:'102',position:37});
    await player.resume();
    assert.deepEqual(requests.slice(-2),[[102,'hires'],[102,'lossless']]);
    assert.equal(env.audio.seeks.at(-1)[2],37);
    await waitFor(() => player.getState().playback.current === 37);
    await player.previous({ restartCurrent:false });
    assert.equal(String(player.getState().song.id),'101');
  } finally { await session.dispose(); }
});

test('服务端直接返回标准时仍尝试无损和极高，保留可播地址，登录失效不重试', async () => {
  const fallback = createApi(), levels = [];
  const env = await boot({ async api(path, params) {
    if (path !== '/api/song/enhance/player/url/v1') return fallback(path, params);
    levels.push(params.level);
    const id = Number(JSON.parse(params.ids)[0]);
    if (id === 103) return {code:301};
    if (id === 102 && params.level === 'lossless') return {code:200, data:[]};
    const response = await fallback(path, params);
    if (params.level === 'lossless') response.data[0].level='lossless';
    return response;
  }});
  const session = env.window.NiceNCM.sdk.music.createSession({persist:false});
  try {
    await session.view.initialized;
    const {play,player} = session.view;
    await play(songCopy(101));
    assert.equal(env.audio.loaded.get(player.getState().playback.playId).level,'lossless');
    await play(songCopy(102));
    assert.equal(env.audio.loaded.get(player.getState().playback.playId).level,'standard');
    await assert.rejects(play(songCopy(103)),err=>err.code===301);
    assert.deepEqual(levels,['hires','lossless','hires','lossless','exhigh','hires']);
  } finally { await session.dispose(); }
});

test('双主题共享会话按 Hi-Res → 无损 → 极高 → 标准逐档取流，四档均不可用时停止', async () => {
  const api = createApi(), requests = [];
  const env = await boot({ async api(path, params) {
    if (path !== '/api/song/enhance/player/url/v1') return api(path, params);
    const { level } = params, id = Number(JSON.parse(params.ids)[0]);
    requests.push([id, level]);
    if (level === 'hires') return { code: 403 };
    if (level === 'lossless') return { code: 200, data: [{ code: 404, url: null }] };
    if (id === 103 || (id === 102 && level === 'exhigh')) return { code: 200, data: [] };
    const response = await api(path, params);
    Object.assign(response.data[0], { level, url: 'https://cdn.example.test/' + level + '/' + id });
    return response;
  } });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  try {
    await session.view.initialized;
    const { play, player } = session.view, queue = [101,102,103].map(songCopy);
    const loaded = () => env.audio.loaded.get(player.getState().playback.playId);
    await play(queue[0], { queue });
    assert.equal(loaded().level, 'exhigh');
    assert.match(loaded().musicurl, /exhigh\/101$/);
    await player.next();
    assert.equal(loaded().level, 'standard');
    assert.match(loaded().musicurl, /standard\/102$/);
    await player.previous({ restartCurrent: false });
    assert.equal(loaded().level, 'exhigh');
    assert.equal(player.getState().playback.audioCache.urlSource, 'memory');
    await assert.rejects(play(queue[2]), { code: 'PLAY_UNAVAILABLE' });
    assert.equal(env.audio.plays.length, 3);
    assert.deepEqual(requests, [
      [101,'hires'], [101,'lossless'], [101,'exhigh'],
      [102,'hires'], [102,'lossless'], [102,'exhigh'], [102,'standard'],
      [103,'hires'], [103,'lossless'], [103,'exhigh'], [103,'standard']
    ]);
  } finally { await session.dispose(); }
});

test('提前返回极高时只补查无损，全部为试听时保留试听，服务故障不逐档重试', async () => {
  const api = createApi(), levels = [];
  const env = await boot({ async api(path, params) {
    const response = await api(path, params);
    if (path !== '/api/song/enhance/player/url/v1') return response;
    const audio = response.data[0];
    levels.push(params.level);
    if (audio.id === 103) return { code: 500 };
    if (audio.id === 102) {
      audio.level = params.level;
      audio.freeTrialInfo = { start: 0, end: 30 };
    } else audio.level = params.level === 'hires' ? 'exhigh' : 'standard';
    return response;
  } });
  const { playback } = env.window.NiceNCM.sdk;
  const play = id => playback.play(id, { level: 'hires' });
  const first = await play(101);
  assert.equal(env.audio.loaded.get(first.playId).level, 'exhigh');
  assert.deepEqual(levels.splice(0), ['hires', 'lossless']);
  const second = await play(102);
  assert.equal(env.audio.loaded.get(second.playId).freeTrialInfo.end, 30);
  assert.deepEqual(levels.splice(0), ['hires', 'lossless', 'exhigh', 'standard']);
  await assert.rejects(play(103), { code: 500 });
  assert.deepEqual(levels, ['hires']);
});

test('试听继续降级寻找完整音源，降级途中登录失效或切歌立即停止', async () => {
  const api = createApi(), requests = [];
  let release;
  const env = await boot({ async api(path, params) {
    const response = await api(path, params);
    if (path !== '/api/song/enhance/player/url/v1') return response;
    const { level } = params, audio = response.data[0];
    requests.push([audio.id, level]);
    if (audio.id === 102 && level === 'exhigh') return { code: 301 };
    if (audio.id === 103 && level === 'lossless') await new Promise(resolve => { release = resolve; });
    audio.level = level;
    if (level !== 'standard') audio.freeTrialInfo = { start: 0, end: 30 };
    return response;
  } });
  const { playback } = env.window.NiceNCM.sdk;
  const play = id => playback.play(id, { level: 'hires' });
  const first = await play(101);
  assert.equal(env.audio.loaded.get(first.playId).level, 'standard');
  assert.equal(env.audio.loaded.get(first.playId).freeTrialInfo, null);
  await assert.rejects(play(102), { code: 301 });
  const cancelled = assert.rejects(play(103), { code: 'CANCELLED' });
  await waitFor(() => release);
  const next = await play(101);
  release();
  await cancelled;
  assert.equal(playback.getState().playId, next.playId);
  assert.deepEqual(requests, [
    [101,'hires'], [101,'lossless'], [101,'exhigh'], [101,'standard'],
    [102,'hires'], [102,'lossless'], [102,'exhigh'],
    [103,'hires'], [103,'lossless']
  ]);
  await playback.stop();
});

async function openMini(env) {
  const { window, calls } = env;
  window.BroadcastChannel = BroadcastChannel;
  window.screen = { availWidth: 1280, availHeight: 760 };
  const mini = window.NiceNCM._mini;
  await mini.toggle();
  const [url, rect, flags] = calls.find(c => c.name === 'winhelper.launchWindow').args;
  const token = new URL(url).searchParams.get('nicencm-mini');
  assert.ok(token && flags.taskbarButton && !flags.visible, 'launch mini as a separate window before showing it');
  const bus = new BroadcastChannel('NiceNCM.mini.' + token);
  bus.unref();
  const messages = [];
  bus.onmessage = event => messages.push(event.data);
  bus.postMessage({ action: 'hello' });
  await waitFor(() => messages[0]?.action === 'show');
  bus.postMessage({ action: 'ready' });
  await waitFor(() => messages[1]?.action === 'state');
  return { bus, rect, messages, mini };
}

test('原版迷你播放器同步媒体，限制过期指令，关闭不停止播放', async t => {
  const env = await boot();
  const { channel } = env.window;
  const actions = [];
  channel.registerCall('player.onaction', action => actions.push(action));
  channel.registerCall('audioplayer.onLoad', () => {});
  channel.call('player.setInfo', () => {}, [{ playId: '42', songName: '月光', artistName: '乐队' }]);
  channel.call('player.setMiniPlayerState', () => {}, [{ playstate: 0 }]);
  env.emit('audioplayer.onLoad', 'handle', { duration: 180, code: 0 });
  const { rect, messages, mini, bus } = await openMini(env);
  t.after(() => { bus.close(); env.window.dispatchEvent({ type: 'pagehide' }); });
  assert.equal(rect.width, 360);
  assert.equal(rect.height, 124);
  assert.equal(messages[1].state.title, '月光');
  bus.postMessage({ action: 'next', id: '41' });
  bus.postMessage({ action: 'toggle', id: '42' });
  bus.postMessage({ action: 'seek', id: '42', value: 181 });
  bus.postMessage({ action: 'seek', id: '42', value: 10 });
  await waitFor(() => env.audio.seeks.length);
  assert.deepEqual(actions, ['pause']);
  assert.equal(env.audio.seeks[0][2], 10);
  await mini.toggle();
  await waitFor(() => messages.at(-1).action === 'close');
  assert.equal(mini.active, false);
  assert.equal(env.audio.stops.length, 0);
});

test('Spotify 极简播放器在主窗口隐藏后继续控制播放并修正屏幕外位置', async t => {
  const env = await boot();
  const app = env.window.NiceNCM;
  const session = app.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  app._mini.spotify(session.view.player, session.view);
  await session.view.play(songCopy(101));
  app._mini.configure({ compact: true, pinned: false, x: -600, y: 900 });
  await app.sdk.window.hideToTray();
  assert.ok(env.calls.some(c => c.name === 'winhelper.showWindow' && c.args[0] === 'hide'));
  const { rect, messages, bus } = await openMini(env);
  t.after(async () => { bus.close(); env.window.dispatchEvent({ type: 'pagehide' }); await session.dispose(); });
  assert.deepEqual([rect.width, rect.height, rect.x, rect.y, rect.topmost], [300, 60, 0, 700, false]);
  const state = messages[1].state;
  assert.equal(state.title, songCopy(101).name);
  bus.postMessage({ action: 'toggle', id: state.id });
  await waitFor(() => messages.some(m => m.state?.status === 'paused'));
  bus.postMessage({ action: 'closed' });
  await waitFor(() => !app._mini.active);
  assert.equal(env.audio.pauses.length, 1);
});

test('迷你播放器按需同步歌词，支持标准抽屉与极简内联尺寸以及原版模式', async t => {
  const env = await boot();
  const app = env.window.NiceNCM;
  const session = app.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  app._mini.spotify(session.view.player, session.view);
  await session.view.play(songCopy(101));
  const { rect, messages, bus } = await openMini(env);
  t.after(async () => { bus.close(); env.window.dispatchEvent({ type: 'pagehide' }); await session.dispose(); });
  assert.deepEqual([rect.width, rect.height], [360, 124]);
  assert.equal(messages.some(m => m.action === 'lyrics'), false, '关闭歌词时不主动拉取');
  bus.postMessage({ action: 'lyrics', value: true });
  await waitFor(() => messages.some(m => m.action === 'lyrics' && m.lyrics?.status === 'ready' && m.lyrics.lines.length === 2));
  const ready = messages.find(m => m.action === 'lyrics' && m.lyrics?.status === 'ready');
  assert.equal(ready.lyrics.lines[0].text, '第一行');
  assert.equal(ready.lyrics.lines[0].translation, 'First line');
  const expanded = await app._mini.placement({ ...app._mini.settings(), compact: false, lyrics: true });
  const compactLyrics = await app._mini.placement({ ...app._mini.settings(), compact: true, lyrics: true });
  assert.deepEqual([expanded.width, expanded.height], [360, 284]);
  assert.deepEqual([compactLyrics.width, compactLyrics.height], [324, 60]);
  bus.postMessage({ action: 'closed' });
  await waitFor(() => !app._mini.active);

  // 原版模式打开时若已启用歌词，直接同步原版正在播放的曲目歌词
  const origEnv = await boot();
  const origApp = origEnv.window.NiceNCM;
  origApp._mini.configure({ lyrics: true });
  origEnv.window.channel.call('player.setInfo', () => {}, [{ playId: '42', songName: '月光', artistName: '乐队' }]);
  origEnv.window.channel.call('player.setMiniPlayerState', () => {}, [{ playstate: 0 }]);
  const orig = await openMini(origEnv);
  t.after(() => { orig.bus.close(); origEnv.window.dispatchEvent({ type: 'pagehide' }); });
  assert.deepEqual([orig.rect.width, orig.rect.height], [360, 284]);
  await waitFor(() => orig.messages.some(m => m.action === 'lyrics' && m.lyrics?.status === 'ready' && m.lyrics.lines.length === 2));
});

test('托盘弹窗启动失败且主窗口无焦点时，恢复主窗口并显示可操作的备用菜单', async t => {
  const env = await boot();
  const app = env.window.NiceNCM;
  const channel = env.window.channel;
  env.window.screen = { availWidth: 1920, availHeight: 1040 };
  env.document.hasFocus = () => false;
  const session = app.sdk.music.createSession({ persist: false });
  t.after(() => session.dispose());
  await session.view.initialized;
  const call = channel.call;
  channel.call = function(name, ...args) {
    if (name === 'winhelper.launchWindow') throw new Error('launch failed');
    return call.call(this, name, ...args);
  };
  let menu;
  app._trayMenuUi = { ...app._trayMenuUi, showFallback: action => { menu = action; } };
  env.emit('trayicon.onrightclick', 1800, 1000);
  await waitFor(() => menu);
  assert.ok(env.calls.some(c => c.name === 'winhelper.showWindow' && c.args[0] === 'show'));
  assert.equal(env.storageMap.getItem('nicencm.trayMenu.state.v1'), null);
  menu('open');
  menu('open');
  await waitFor(() => env.calls.filter(c => c.name === 'winhelper.bringWindowToTop').length === 2);
});

test('Spotify 窗口支持全部 8 个方向缩放并在完成后保存窗口尺寸', async () => {
  const env = await boot();
  const win = env.window.NiceNCM.sdk.window;
  const edges = ['left', 'top', 'right', 'bottom', 'topleft', 'topright', 'bottomleft', 'bottomright'];
  for (const edge of edges) await win.resize(edge);
  assert.deepEqual(env.calls.filter(c => c.name === 'winhelper.sizeWindow').map(c => c.args[0]), edges);
  assert.ok(env.calls.filter(c => c.name === 'winhelper.getWindowPosition').length >= edges.length);
  await assert.rejects(win.resize('center'), /unsupported resize edge/);
});

test('切回原版前先释放全局热键和圆角，pagehide 卸载期不再发起新的原生桥接调用', async () => {
  const corners = [];
  const env = await boot({
    smtcToken: 'fixture', windowPage: '9',
    storage: { setting: JSON.stringify({ activateGlobal: true, mediaHotkey: false }) },
    fetchNowPlaying: async (url, init) => {
      if (String(url).endsWith('/nicencm/window-corners')) corners.push(init.body);
      return { ok: true, json: async () => ({ ok: true }) };
    }
  });
  const app = env.window.NiceNCM;
  corners.length = 0;
  const session = app.sdk.music.createSession({ persist: false });
  await session.view.initialized;
  app._globalHotkeys.start(session.view.player);
  await waitFor(() => env.calls.some(c => c.name === 'winhelper.registerHotkey'));
  for (const c of env.calls.filter(c => c.name === 'winhelper.registerHotkey')) {
    env.emit('winhelper.onRegisterHotkeyResult', c.args[0], true, 0, c.args[3]);
  }
  const channel = env.window.channel, origCall = channel.call;
  channel.call = function (name, callback, args) {
    if (name === 'winhelper.unregisterHotkey') {
      const result = origCall(name, callback, args);
      env.emit('winhelper.onUnregisterHotkeyResult', args[0], true, 0, args[2]);
      return result;
    }
    return origCall(name, callback, args);
  };
  let callsBeforeNav = 0;
  await session.view.leave(() => {
    callsBeforeNav = env.calls.length;
    env.window.dispatchEvent({ type: 'pagehide' });
  }, { switching: true });
  await env.settle();
  assert.ok(env.calls.slice(0, callsBeforeNav).some(c => c.name === 'winhelper.unregisterHotkey'),
    '导航前已释放全局热键');
  assert.ok(corners.some(body => body.endsWith(' restore')), '导航前已恢复窗口圆角');
  assert.deepEqual(env.calls.slice(callsBeforeNav).map(c => c.name), [],
    'pagehide 卸载期间不向即将销毁的 V8 上下文发起新的 channel.call');
  await session.dispose();
});

test('读取喜欢歌曲 ID 绕过短期索引缓存，能及时同步其他主题的改动', async () => {
  const likedTrackIds = [101, 102];
  const baseApi = createApi();
  const env = await boot({
    api: async (path, params) => {
      if (path === '/api/v6/playlist/detail' && String(params.id) === '9000') {
        return {
          code: 200,
          playlist: {
            id: 9000, name: '我喜欢的音乐', specialType: 5, subscribed: false,
            creator: { userId: TEST_USER.userId }, trackCount: likedTrackIds.length,
            trackIds: likedTrackIds.map(id => ({ id, v: 1 }))
          }
        };
      }
      return baseApi(path, params);
    }
  });
  const app = env.window.NiceNCM;
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const channel = env.window.channel, origCall = channel.call;
  channel.call = function (name, callback, args) {
    if (name === 'storage.execsql') {
      queueMicrotask(() => env.emit('storage.onexecsqldone', args[0], 0, []));
      return;
    }
    return origCall.call(this, name, callback, args);
  };
  assert.deepEqual(Array.from(await app.sdk.songs.getLikedIds()), ['101', '102']);
  likedTrackIds.push(103);
  assert.deepEqual(Array.from(await app.sdk.songs.getLikedIds()), ['101', '102', '103']);
});

function appleThemeSource() {
  return ['src/sdk/presentation.js', 'src/ui/queue.js', 'themes/AppleMusic/shared.js', 'themes/AppleMusic/library.js', 'themes/AppleMusic/views.js', 'themes/AppleMusic/dialogs.js', 'themes/AppleMusic/theme.js']
    .map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
}
test('Apple Music 主题在已有喜欢快照时启动即同步，进入喜欢页时也会触发刷新', async () => {
  const source = appleThemeSource();
  const loaded = [];
  const makeEl = () => {
    const listeners = new Map(), attrs = new Map(), classes = new Set();
    return {
      innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, scrollTop: 0,
      dataset: {}, style: { setProperty() {}, removeProperty() {} },
      classList: { toggle(k, v) { v === undefined ? (classes.has(k) ? classes.delete(k) : classes.add(k)) : (v ? classes.add(k) : classes.delete(k)); }, add(k) { classes.add(k); }, remove(k) { classes.delete(k); } },
      setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute(k) { return attrs.get(k) ?? null; }, removeAttribute(k) { attrs.delete(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn)); },
      dispatch(type, event = {}) { for (const fn of listeners.get(type) || []) fn(event); },
      insertAdjacentHTML(pos, html) { this.innerHTML += html; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      append() {}, replaceChildren() {}, remove() {}, closest() { return null; }, cloneNode() { return makeEl(); },
      firstElementChild: { style: {}, innerHTML: '' }
    };
  };
  const elements = new Map();
  const bySelector = sel => {
    if (!elements.has(sel)) elements.set(sel, makeEl());
    return elements.get(sel);
  };
  const root = {
    innerHTML: '',
    querySelector: bySelector,
    querySelectorAll() { return []; }
  };
  const model = {
    account: { userId: '42', profile: { nickname: 'Tester' } },
    verified: true,
    likes: { ids: new Set(['101', '102']), pending: new Set(), loaded: true, error: null },
    created: { key: 'created', loaded: true, loading: false, items: [
      { id: 9000, name: '我喜欢的音乐', specialType: 5, coverImgUrl: 'https://old.example/cover.jpg' },
      { id: 9001, name: '我的歌单', specialType: 0, coverImgUrl: 'https://p.example/1.jpg' }
    ], more: false, error: null },
    subscribed: { key: 'subscribed', loaded: true, loading: false, items: [
      { id: 9999, name: '朋友喜欢的音乐', specialType: 5, subscribed: true, coverImgUrl: 'https://friend.example/cover.jpg' }
    ], more: false, error: null },
    liked: { key: 'liked', loaded: true, loading: false, items: [songCopy(101)],
      meta: { id: 9000, name: '我喜欢的音乐', specialType: 5, coverImgUrl: 'https://fresh.example/cover.jpg' },
      source: 'playlist:9000', error: null },
    recommended: { key: 'recommended', loaded: true, loading: false, items: [], error: null },
    playlist: { key: '', loaded: false, loading: false, items: [], error: null },
    album: { key: '', loaded: false, loading: false, items: [], error: null },
    queue: { key: 'queue', loaded: true, loading: false, items: [], error: null }
  };
  const context = {
    appleMusicStyles: '', appleStageStyles: '', appleAlbumStyles: '',
    createAppleStage: () => ({ show() {}, sync() {}, fullscreen: () => false, toggleFullscreen() {}, visible: false, dispose() {} }),
    ResizeObserver: class { observe() {} disconnect() {} },
    Intl, Map, Set, URL, Promise, Math, Date, Number, String, Array, Object, JSON,
    setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
    localStorage: { getItem: () => null, setItem() {} },
    document: { createElement: makeEl },
    window: {
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {}, removeEventListener() {},
      localStorage: { getItem: () => null, setItem() {} },
      NiceNCM: { _recentTracks: () => ({ list: () => [], record: () => false }) }
    }
  };
  const appleTheme = vm.runInNewContext(source + '\nappleMusicTheme;', context);
  const cleanup = appleTheme.mount({
    root,
    sdk: {
      window: { observeState: () => ({ dispose() {}, toggleMaximize() {} }) },
      presentation: {
        album: song => song?.al || {},
        artists: song => (song?.ar || []).map(a => a.name).join(' / '),
        artwork: url => url || '',
        songInfo: song => ({ coverUrl: song?.al?.picUrl || '' }),
        time: () => '0:00'
      }
    },
    music: {
      initialized: Promise.resolve(model.account),
      onError: () => () => {},
      volume: () => 0.7,
      player: {
        getState: () => ({ song: null, queue: [], source: null, shuffle: false, repeatOne: false, dynamic: false, loading: false, playback: { status: 'idle', current: 0, duration: 0, volume: 0.7 } }),
        subscribe: () => () => {}
      },
      library: {
        getState: () => model,
        subscribe: () => () => {},
        canLike: () => true,
        load: async name => { loaded.push(name); }
      }
    },
    theme: {
      settings: { get: () => ({ appearance: 'dark', accent: 'blue', playlistOrder: 'original', motion: false }), subscribe: () => () => {} }
    }
  });
  try {
    await waitFor(() => loaded.includes('liked'), { message: 'startup should sync liked snapshot' });
    assert.ok(loaded.includes('created') && loaded.includes('subscribed') && loaded.includes('liked'));
    assert.ok(bySelector('#lists').innerHTML.includes('https://fresh.example/cover.jpg'), '侧栏优先展示最新同步的喜欢歌单封面');
    assert.ok(bySelector('#lists').innerHTML.includes('朋友喜欢的音乐'), '侧栏保留收藏的他人的喜欢歌单');
    const beforeClick = loaded.filter(name => name === 'liked').length;
    const likedButton = { disabled: false, dataset: { page: 'liked', id: '' }, classList: { contains: () => false }, closest() { return this; } };
    bySelector('.am').dispatch('click', { target: { closest: () => likedButton } });
    await waitFor(() => loaded.filter(name => name === 'liked').length === beforeClick + 1, { message: 'visiting liked page should refresh' });
  } finally {
    cleanup();
  }
});

test('Apple Music 主题在已有恢复播放曲目时打开默认进入主页', async () => {
  const source = appleThemeSource();
  const loaded = [];
  const makeEl = () => {
    const listeners = new Map(), attrs = new Map(), classes = new Set();
    return {
      innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, scrollTop: 0,
      dataset: {}, style: { setProperty() {}, removeProperty() {} },
      classList: {
        toggle(k, v) { v === undefined ? (classes.has(k) ? classes.delete(k) : classes.add(k)) : (v ? classes.add(k) : classes.delete(k)); },
        add(k) { classes.add(k); }, remove(k) { classes.delete(k); }, contains(k) { return classes.has(k); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute(k) { return attrs.get(k) ?? null; }, removeAttribute(k) { attrs.delete(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn)); },
      insertAdjacentHTML(pos, html) { this.innerHTML += html; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      append() {}, replaceChildren() {}, remove() {}, closest() { return null; }, cloneNode() { return makeEl(); },
      firstElementChild: { style: {}, innerHTML: '' }
    };
  };
  const elements = new Map();
  const bySelector = sel => {
    if (!elements.has(sel)) elements.set(sel, makeEl());
    return elements.get(sel);
  };
  const navHome = makeEl();
  navHome.dataset.page = 'home';
  const navAlbums = makeEl();
  navAlbums.dataset.page = 'albums';
  const root = {
    innerHTML: '',
    querySelector: bySelector,
    querySelectorAll(sel) { return sel === 'aside [data-page]' ? [navHome, navAlbums] : []; }
  };
  const restoredSong = { id: 101, name: '星际漫游', ar: [{ id: 1, name: '林海' }], al: { id: 3, name: '银河', picUrl: 'https://p.example/al.jpg' }, dt: 240000 };
  const model = {
    account: { userId: '42', profile: { nickname: 'Tester' } },
    verified: true,
    likes: { ids: new Set(), pending: new Set(), loaded: true, error: null },
    created: { key: 'created', loaded: true, loading: false, items: [], more: false, error: null },
    subscribed: { key: 'subscribed', loaded: true, loading: false, items: [], more: false, error: null },
    liked: { key: 'liked', loaded: false, loading: false, items: [], meta: null, error: null },
    recommended: { key: 'recommended', loaded: false, loading: false, items: [], error: null },
    playlist: { key: '', loaded: false, loading: false, items: [], error: null },
    album: { key: '', loaded: false, loading: false, items: [], error: null },
    queue: { key: 'queue', loaded: true, loading: false, items: [restoredSong], error: null }
  };
  const context = {
    appleMusicStyles: '', appleStageStyles: '', appleAlbumStyles: '',
    createAppleStage: () => ({ show() {}, sync() {}, fullscreen: () => false, toggleFullscreen() {}, visible: false, dispose() {} }),
    ResizeObserver: class { observe() {} disconnect() {} },
    Intl, Map, Set, URL, Promise, Math, Date, Number, String, Array, Object, JSON,
    setTimeout, clearTimeout, setInterval, clearInterval, requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
    localStorage: { getItem: () => null, setItem() {} },
    document: { createElement: makeEl },
    window: {
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      addEventListener() {}, removeEventListener() {},
      localStorage: { getItem: () => null, setItem() {} },
      NiceNCM: { _recentTracks: () => ({ list: () => [], record: () => false }) }
    }
  };
  const appleTheme = vm.runInNewContext(source + '\nappleMusicTheme;', context);
  const cleanup = appleTheme.mount({
    root,
    sdk: {
      window: { observeState: () => ({ dispose() {}, toggleMaximize() {} }) },
      presentation: {
        album: song => song?.al || {},
        artists: song => (song?.ar || []).map(a => a.name).join(' / '),
        artwork: url => url || '',
        songInfo: song => ({ coverUrl: song?.al?.picUrl || '' }),
        time: () => '0:00'
      }
    },
    music: {
      initialized: Promise.resolve(model.account),
      onError: () => () => {},
      volume: () => 0.7,
      player: {
        getState: () => ({ song: restoredSong, queue: [restoredSong], source: null, shuffle: false, repeatOne: false, dynamic: false, loading: false, playback: { status: 'paused', current: 30, duration: 240, volume: 0.7 } }),
        subscribe: () => () => {}
      },
      library: {
        getState: () => model,
        subscribe: () => () => {},
        canLike: () => true,
        load: async name => { loaded.push(name); }
      }
    },
    theme: {
      settings: { get: () => ({ appearance: 'dark', accent: 'blue', playlistOrder: 'original', motion: false }), subscribe: () => () => {} }
    }
  });
  try {
    await waitFor(() => loaded.includes('recommended'), { message: 'startup should open home and load recommended' });
    assert.ok(!loaded.includes('album'), '启动不应默认跳转到当前歌曲专辑页');
    assert.ok(navHome.classList.contains('active') && !navAlbums.classList.contains('active'), '侧栏应高亮主页入口');
    assert.ok(bySelector('main').innerHTML.includes('<h1>主页</h1>'), '主区域应渲染 Apple Music 主页');
  } finally {
    cleanup();
  }
});

test('Apple Music 主题支持外观细项设置与侧栏听歌报告视图', async () => {
  const listeningSrc = readFileSync(new URL('../src/sdk/listening.js', import.meta.url), 'utf8');
  const reportSrc = readFileSync(new URL('../themes/AppleMusic/report.js', import.meta.url), 'utf8');
  const themeSrc = appleThemeSource();
  const storageMap = new Map();
  const storage = {
    get length() { return storageMap.size; },
    key(index) { return Array.from(storageMap.keys())[index] ?? null; },
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); }
  };
  const makeEl = () => {
    const listeners = new Map(), attrs = new Map(), classes = new Set(), props = new Map();
    return {
      innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, scrollTop: 0, open: false, className: '',
      dataset: {},
      style: {
        fontFamily: '',
        setProperty(k, v) { props.set(k, String(v)); },
        getPropertyValue(k) { return props.get(k) || ''; },
        removeProperty(k) { props.delete(k); }
      },
      classList: { toggle(k, v) { v === undefined ? (classes.has(k) ? classes.delete(k) : classes.add(k)) : (v ? classes.add(k) : classes.delete(k)); }, add(k) { classes.add(k); }, remove(k) { classes.delete(k); }, contains(k) { return classes.has(k); } },
      setAttribute(k, v) { attrs.set(k, String(v)); }, getAttribute(k) { return attrs.get(k) ?? null; }, removeAttribute(k) { attrs.delete(k); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, []); listeners.get(type).push(fn); },
      removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn)); },
      dispatch(type, event = {}) { for (const fn of listeners.get(type) || []) fn(event); },
      showModal() { this.open = true; }, close() { this.open = false; this.dispatch('close'); },
      contains() { return false; },
      insertAdjacentHTML(pos, html) { this.innerHTML += html; },
      querySelector() { return null; }, querySelectorAll() { return []; },
      append() {}, replaceChildren() {}, remove() {}, closest() { return null; }, cloneNode() { return makeEl(); },
      firstElementChild: { style: {}, innerHTML: '' }
    };
  };
  const elements = new Map();
  const bySelector = sel => {
    if (!elements.has(sel)) elements.set(sel, makeEl());
    return elements.get(sel);
  };
  const root = { innerHTML: '', activeElement: null, querySelector: bySelector, querySelectorAll() { return []; } };
  const model = {
    account: { userId: '42', profile: { nickname: 'Tester' } },
    verified: true,
    likes: { ids: new Set(['101', '102']), pending: new Set(), loaded: true, error: null },
    created: { key: 'created', loaded: true, loading: false, items: [], more: false, error: null },
    subscribed: { key: 'subscribed', loaded: true, loading: false, items: [], more: false, error: null },
    liked: { key: 'liked', loaded: true, loading: false, items: [], meta: null, error: null },
    recommended: { key: 'recommended', loaded: true, loading: false, items: [], error: null },
    playlist: { key: '', loaded: false, loading: false, items: [], error: null },
    album: { key: '', loaded: false, loading: false, items: [], error: null },
    queue: { key: 'queue', loaded: true, loading: false, items: [], error: null }
  };
  let currentPrefs = {
    appearance: 'dark', accent: 'blue', typeface: 'serif', sidebarWidth: 268, radius: 16,
    closeBehavior: 'tray', playlistOrder: 'original', recordTime: true, motion: true, haze: 68,
    wordGlow: true, lyricsDisplay: 'translation', lyricsSize: 100, autoScroll: true
  };
  let onSettingsChange = null;
  let nowMs = Date.now();
  const win = {
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    localStorage: storage,
    NiceNCM: { _recentTracks: () => ({ list: () => [], record: () => false }) }
  };
  const context = {
    appleMusicStyles: '', appleStageStyles: '', appleAlbumStyles: '', appleReportStyles: '',
    createAppleStage: () => ({ show() {}, sync() {}, fullscreen: () => false, toggleFullscreen() {}, visible: false, dispose() {} }),
    ResizeObserver: class { observe() {} disconnect() {} },
    Intl, Map, Set, URL, Promise, Math, Date, Number, String, Array, Object, JSON,
    setTimeout, clearTimeout, setInterval, clearInterval,
    requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
    localStorage: storage,
    document: { createElement: makeEl },
    window: win
  };
  vm.runInNewContext(listeningSrc, context);
  // Seed one listening session for user 42 so report renders real song stats and online artwork.
  const seeded = win.NiceNCM._listening.create(storage, '42', () => nowMs);
  const track = { id: 101, name: '星际漫游', ar: [{ id: 1, name: '林海' }], al: { id: 2, name: '银河', picUrl: 'https://p1.music.126.net/test-cover.jpg' }, dt: 240000 };
  seeded.update({ song: track, playback: { status: 'playing', playId: 'p-apple-1', songId: '101', current: 0, duration: 240, buffering: false } });
  nowMs += 45000;
  seeded.update({ song: track, playback: { status: 'paused', playId: 'p-apple-1', songId: '101', current: 45, duration: 240, buffering: false } });
  vm.runInNewContext(reportSrc, context);
  const appleTheme = vm.runInNewContext(themeSrc + '\nappleMusicTheme;', context);

  // Verify newly added schema fields exist with expected defaults.
  assert.equal(appleTheme.fields.typeface.default, 'default');
  assert.equal(appleTheme.fields.sidebarWidth.default, 228);
  assert.equal(appleTheme.fields.radius.default, 10);
  assert.equal(appleTheme.fields.recordTime.default, true);
  assert.equal(appleTheme.fields.haze.default, 42);
  assert.equal(appleTheme.fields.ambientBlur.default, 35);

  const cleanup = appleTheme.mount({
    root,
    sdk: {
      window: { observeState: () => ({ dispose() {}, toggleMaximize() {} }) },
      presentation: {
        album: song => song?.al || {},
        artists: song => (song?.ar || []).map(a => a.name).join(' / '),
        artwork: url => url || '',
        songInfo: song => ({ coverUrl: song?.al?.picUrl || '' }),
        time: () => '0:00'
      }
    },
    music: {
      initialized: Promise.resolve(model.account),
      onError: () => () => {},
      volume: () => 0.7,
      player: {
        getState: () => ({ song: null, queue: [], source: null, shuffle: false, repeatOne: false, dynamic: false, loading: false, playback: { status: 'idle', current: 0, duration: 0, volume: 0.7 } }),
        subscribe: () => () => {}
      },
      library: {
        getState: () => model,
        subscribe: () => () => {},
        canLike: () => true,
        load: async () => {}
      }
    },
    theme: {
      settings: {
        get: () => currentPrefs,
        subscribe(fn) { onSettingsChange = fn; return () => {}; }
      }
    }
  });
  try {
    // 1. Sidebar entry exists and appearance settings apply CSS variables & fontFamily.
    assert.ok(root.innerHTML.includes('data-page="listening"'), 'Apple Music 侧栏应包含听歌报告入口');
    const appEl = bySelector('.am');
    assert.equal(appEl.style.getPropertyValue('--sidebar'), 'min(268px,32vw)');
    assert.equal(appEl.style.getPropertyValue('--radius'), '16px');
    assert.equal(appEl.style.getPropertyValue('--haze'), '0.68');
    assert.ok(appEl.style.fontFamily.includes('SimSun'), '宋体设置应应用到 Apple Music 根容器');

    // 2. Navigating to listening report renders real stats, tabs, period switch, and clear confirmation.
    const reportNav = { disabled: false, dataset: { page: 'listening', id: '' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => reportNav } });
    const mainEl = bySelector('main');
    assert.ok(mainEl.innerHTML.includes('听歌报告') && mainEl.innerHTML.includes('星际漫游'), '听歌报告总览应展示本机统计曲目');
    assert.ok(mainEl.innerHTML.includes('APPLE MUSIC REPLAY') && mainEl.innerHTML.includes('am-rp-spotlight'), '总览应渲染 Apple Music Replay 眉标与最常听焦点卡');
    assert.ok(mainEl.innerHTML.includes('https://p1.music.126.net/test-cover.jpg'), '在线歌曲封面应呈现在听歌报告中');

    const yearTab = { disabled: false, dataset: { report: 'year' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => yearTab } });
    assert.ok(mainEl.innerHTML.includes('am-rp-month-card') && mainEl.innerHTML.includes('月度足迹'), '年报视图应展示 Apple Music 月度足迹卡片墙');
    const monthTab = { disabled: false, dataset: { report: 'month' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => monthTab } });

    const songsTab = { disabled: false, dataset: { report: 'songsDetail' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => songsTab } });
    assert.ok(mainEl.innerHTML.includes('单曲统计') && mainEl.innerHTML.includes('星际漫游'), '应切换到单曲统计页');

    const memoriesTab = { disabled: false, dataset: { report: 'memories' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => memoriesTab } });
    assert.ok(mainEl.innerHTML.includes('听歌成就') && mainEl.innerHTML.includes('2 首') && mainEl.innerHTML.includes('am-award-ring'), '成就页应展示环形里程碑徽章与当前账号喜欢的歌曲数');

    // 3. Toggling recordTime updates the paused status copy in the report footer.
    currentPrefs = { ...currentPrefs, recordTime: false, typeface: 'default', sidebarWidth: 204, radius: 4, haze: 20 };
    onSettingsChange(currentPrefs);
    assert.equal(appEl.style.fontFamily, '');
    assert.equal(appEl.style.getPropertyValue('--sidebar'), 'min(204px,32vw)');
    assert.equal(appEl.style.getPropertyValue('--radius'), '4px');
    assert.equal(appEl.style.getPropertyValue('--haze'), '0.2');
    assert.ok(mainEl.innerHTML.includes('已暂停记录'), '关闭记录开关后应显示已暂停提示');

    // 4. Clearing the report removes stored stats.
    const clearBtn = { disabled: false, dataset: { report: 'clear' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => clearBtn } });
    assert.equal(bySelector('dialog').open, true, '点击清空报告应弹出确认框');
    const confirmBtn = { disabled: false, dataset: { report: 'confirm-clear' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => confirmBtn } });
    const overviewTab = { disabled: false, dataset: { report: 'overview' }, classList: { contains: () => false }, closest() { return this; } };
    appEl.dispatch('click', { target: { closest: () => overviewTab } });
    assert.ok(!mainEl.innerHTML.includes('星际漫游') && mainEl.innerHTML.includes('这段时间还没有听歌记录'), '确认清空后报告应重置为空');
  } finally {
    cleanup();
  }
});

test('SMTC 清空已播放曲目时不抛空指针且正确发送 track: 0', async () => {
  const smtcCalls = [];
  let releasePoll;
  const env = await boot({
    smtcToken: 'tok-smtc-clear',
    fetchNowPlaying: async (url, options) => {
      if (url.endsWith('/nicencm/smtc')) {
        smtcCalls.push(JSON.parse(options.body));
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (url.endsWith('/nicencm/smtc/poll')) {
        const data = await new Promise(resolve => { releasePoll = resolve; });
        return { ok: true, status: 200, json: async () => data };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, version: 1 }) };
    }
  });
  const session = env.window.NiceNCM.sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  await session.view.play(songCopy(101), { queue: [songCopy(101)], source: 'playlist:9001' });
  await waitFor(() => smtcCalls.some(item => item.track > 0), { message: 'initial SMTC track' });
  await env.window.NiceNCM.sdk.player.getActiveSession().clearSystemMedia();
  await waitFor(() => smtcCalls.some(item => item.track === 0), { message: 'SMTC cleared with track 0' });
  await session.dispose();
  releasePoll?.({ inactive: true });
});

test('NowPlaying 的 likeStatus 实时跟随曲库喜欢状态变化', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk;
  const session = sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  const first = songCopy(101);
  await session.view.play(first, { queue: [first], source: 'playlist:9001' });
  assert.equal(sdk.nowPlaying.getState().player.likeStatus, 'LIKED');
  await session.view.library.setLiked(first, false);
  assert.equal(sdk.nowPlaying.getState().player.likeStatus, 'INDIFFERENT');
  await session.view.library.setLiked(first, true);
  assert.equal(sdk.nowPlaying.getState().player.likeStatus, 'LIKED');
  await session.dispose();
});

test('SQLite 缓存在 clear() 之后写入的新条目仍可命中持久化缓存', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const rows = new Map();
  const channel = env.window.channel, origCall = channel.call;
  channel.call = function (name, callback, args) {
    if (name === 'storage.execsql') {
      const [id, query] = args;
      let result = [];
      const insert = query.match(/INSERT OR REPLACE INTO \S+ \(id,jsonStr,updatedAt\) VALUES \('([^']+)','([\s\S]+)',(\d+)\)/);
      const select = query.match(/SELECT jsonStr,updatedAt FROM \S+ WHERE id='([^']+)'/);
      const del = query.match(/DELETE FROM \S+ WHERE id LIKE '([^']+)%'/);
      if (insert) rows.set(insert[1], { jsonStr: insert[2].replace(/''/g, "'"), updatedAt: Number(insert[3]) });
      else if (select && rows.has(select[1])) result = [rows.get(select[1])];
      else if (del) { for (const k of [...rows.keys()]) if (k.startsWith(del[1])) rows.delete(k); }
      queueMicrotask(() => env.emit('storage.onexecsqldone', id, 0, result));
      return;
    }
    return origCall.call(this, name, callback, args);
  };
  await app._libraryCache.clear('u1');
  let loads = 0;
  const first = await app._libraryCache.load('u1', 'k1', async () => ({ v: ++loads }));
  assert.equal(first.v, 1);
  await waitFor(() => rows.has('u1:k1'), { message: 'persisted to sqlite after clear' });
  for (let i = 0; i < 205; i++) await app._libraryCache.load('u2', 'pad-' + i, async () => i);
  const second = await app._libraryCache.load('u1', 'k1', async () => ({ v: ++loads }));
  assert.equal(second.v, 1);
  assert.equal(loads, 1);
});

test('player.dispose() 清理失败后不会永久死锁 activeSession', async () => {
  const env = await boot();
  const sdk = env.window.NiceNCM.sdk;
  const first = sdk.player.createSession({});
  const origCall = env.window.channel.call;
  await first.play(songCopy(101), { queue: [songCopy(101)] });
  env.window.channel.call = function (name, callback, args) {
    if (name === 'audioplayer.stop') {
      queueMicrotask(() => callback?.({ code: 500, message: 'stop failed' }));
      return;
    }
    return origCall.call(this, name, callback, args);
  };
  await first.dispose().catch(() => {});
  env.window.channel.call = origCall;
  assert.equal(sdk.player.getActiveSession(), null);
  const second = sdk.player.createSession({});
  assert.equal(sdk.player.getActiveSession(), second);
  await second.dispose();
});

test('桌面歌词在 Spotify 与 Apple Music 主题下按需同步逐字/翻译歌词、响应原生操作并在 pagehide 清理', async () => {
  const pushed = [];
  const pollQueue = [];
  let releasePoll = null;
  const api = createApi();
  const env = await boot({
    smtcToken: 'tok-desktop-lyrics',
    api: async (path, params) => {
      if (path === '/api/song/lyric/v1') {
        return {
          code: 200,
          yrc: {
            lyric: '[1000,2000](1000,1000,0)你好(2000,1000,0)世界\n[4000,2000](4000,2000,0)第二行'
          },
          tlyric: {
            lyric: '[00:01.00]Hello World\n[00:04.00]Second Line'
          },
          romalrc: {
            lyric: '[00:01.00]ni hao shi jie'
          }
        };
      }
      return api(path, params);
    },
    fetchNowPlaying: async (url, init) => {
      if (String(url).endsWith('/nicencm/smtc')) {
        return { ok: true, status: 200, json: async () => ({ ok: false }) };
      }
      if (String(url).endsWith('/nicencm/desktop-lyrics')) {
        pushed.push(JSON.parse(init.body));
        return { ok: true, status: 200, json: async () => ({ ok: true }) };
      }
      if (String(url).endsWith('/nicencm/desktop-lyrics/poll')) {
        if (pollQueue.length) {
          return { ok: true, status: 200, json: async () => pollQueue.shift() };
        }
        const cmd = await new Promise((resolve, reject) => {
          releasePoll = resolve;
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
        });
        return { ok: true, status: 200, json: async () => cmd };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
  });
  const app = env.window.NiceNCM;
  const dl = app._desktopLyrics;
  const session = app.sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  const track1 = songCopy(101);
  const track2 = songCopy(102);
  await session.view.play(track1, { queue: [track1, track2], source: 'playlist:9001' });

  dl.setAppearance('apple', 'dark', '#fa233b');
  dl.attach(session.view.player, session.view, 'apple');
  assert.equal(dl.active, false, '默认关闭，未开启前不主动弹窗');
  assert.equal(pushed.length, 0);

  await dl.toggle();
  assert.equal(dl.active, true);
  assert.equal(JSON.parse(env.storageMap.getItem('NiceNCM.desktopLyrics.v1')).enabled, true);

  // Advance playback into first word-timed line.
  const playId = session.view.player.getState().playback.playId;
  env.emit('audioplayer.onPlayProgress', playId, 1.4);
  await waitFor(() => pushed.some(p => p.visible && p.mainText === '你好世界'), { message: 'word-timed line pushed' });
  const synced = pushed.findLast(p => p.mainText === '你好世界');
  assert.equal(synced.theme, 'apple');
  assert.equal(synced.accent, '#fa233b');
  assert.equal(synced.subText, 'Hello World');
  assert.equal(synced.wordTimings, '0,2,1000,2000;2,2,2000,3000');
  assert.equal(synced.hasTranslation, true);
  assert.equal(synced.hasRomanization, true);

  // Enable romanization alongside translation -> romaText above + translation below.
  dl.configure({ romanization: true, fontSize: 36 });
  await waitFor(() => pushed.some(p => p.romaText === 'ni hao shi jie' && p.fontSize === 36));

  // Native poll commands: lock, move, resetPosition.
  await waitFor(() => !!releasePoll, { message: 'poll loop active' });
  const sendCmd = async cmd => {
    await waitFor(() => !!releasePoll, { message: 'poll ready for ' + cmd.action });
    const fn = releasePoll;
    releasePoll = null;
    fn(cmd);
  };
  await sendCmd({ action: 'lock', value: true });
  await waitFor(() => dl.settings().locked === true, { message: 'native lock command syncs state' });
  await sendCmd({ action: 'move', x: 320, y: 780 });
  await waitFor(() => dl.settings().x === 320 && dl.settings().y === 780, { message: 'native drag position persisted' });

  // Reset position sends resetPosition flag.
  dl.configure({ x: null, y: null });
  await waitFor(() => pushed.some(p => p.resetPosition === true));
  assert.equal(dl.settings().x, null);

  // Pagehide hides native overlay while keeping enabled preference for next theme load.
  env.window.dispatchEvent({ type: 'pagehide' });
  await waitFor(() => pushed.at(-1)?.visible === false, { message: 'pagehide hides native overlay' });
  assert.equal(JSON.parse(env.storageMap.getItem('NiceNCM.desktopLyrics.v1')).enabled, true);
  await session.dispose();
});

test('桌面歌词原生服务不可用时回滚开关并报告可读错误', async () => {
  const env = await boot({
    smtcToken: 'tok-dl-fail',
    fetchNowPlaying: async url => {
      if (String(url).endsWith('/nicencm/smtc')) {
        return { ok: true, status: 200, json: async () => ({ ok: false }) };
      }
      if (String(url).endsWith('/nicencm/desktop-lyrics')) {
        return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }
  });
  const app = env.window.NiceNCM;
  const dl = app._desktopLyrics;
  const session = app.sdk.music.createSession({ whenReady: () => {}, persist: false });
  await session.initialized;
  dl.attach(session.view.player, session.view, 'spotify');

  await assert.rejects(dl.toggle(), /404|桌面歌词/);
  assert.equal(dl.active, false);
  assert.equal(dl.settings().enabled, false);
  assert.match(dl.error, /NiceNCM DLL/);
  await session.dispose();
});

test('首次切换接管后 Aegis 初始化或加密短暂不可用时会自动重试并读取账号', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  let initCalls = 0, encryptCalls = 0;
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.initAegis') {
      initCalls++;
      if (initCalls === 1) {
        Promise.resolve().then(() => callback({ errorCode: -1 }));
        return;
      }
    }
    if (name === 'network.aegisEncrypt') {
      encryptCalls++;
      if (encryptCalls === 1) {
        Promise.resolve().then(() => callback({ errorCode: 1001, encryptedBody: '' }));
        return;
      }
    }
    return originalCall.call(this, name, callback, args);
  };
  const account = await app.sdk.account.getCurrent();
  assert.equal(account.userId, '42');
  assert.equal(initCalls, 3, 'initAegis 失败及加密失败后均会重新初始化');
  assert.equal(encryptCalls, 2, '加密瞬态失败后自动重试成功');
});

test('存在登录 Cookie 或首次接管时短暂返回空账号会自动重试并验证成功', async () => {
  const fallback = createApi();
  let accountCalls = 0;
  const env = await boot({
    cookies: { MUSIC_U: 'session-token-fixture' },
    api: (path, params) => {
      if (path === '/api/w/nuser/account/get') {
        accountCalls++;
        if (accountCalls <= 2) return { code: 200, profile: null, account: null };
      }
      return fallback(path, params);
    }
  });
  const session = env.window.NiceNCM.sdk.music.createSession({ persist: false });
  const { library } = session.view;
  assert.equal(library.getState().verifying, true, '初始化期间暴露 verifying 状态');
  await session.view.initialized;
  assert.equal(accountCalls, 3);
  assert.equal(library.getState().verified, true);
  assert.equal(library.getState().verifying, false);
  assert.equal(library.getState().account?.userId, '42');
  await session.dispose();
});

test('原版快照缺少 hostResource 时仍可恢复 host 账号，且外层包装 registerCall 后 SQL 缓存仍正常响应', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  app._native.routeSpotifyTray();
  // Simulate CloudMusic's outer registerCall wrapper stripping custom properties from callbacks.
  const wrappedRegister = env.window.channel.registerCall;
  env.window.channel.registerCall = function (event, callback, ...extra) {
    return wrappedRegister.call(this, event, (...args) => callback(...args), ...extra);
  };
  let originalExecHandlerCalled = false;
  const origCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'storage.init') {
      Promise.resolve().then(() => callback({ code: 0 }));
      return;
    }
    if (name === 'storage.execsql') {
      const [reqId, query] = args;
      const rows = query.includes('persistentModel')
        ? [{ uniKey: 'host', jsonStr: JSON.stringify({ data: { uid: 42, nickName: '原版用户' }, clearTime: Date.now() + 60000 }) }]
        : [];
      Promise.resolve().then(() => env.emit('storage.onexecsqldone', reqId, 0, rows));
      Promise.resolve().then(() => callback({}));
      return;
    }
    return origCall.call(this, name, callback, args);
  };
  // Attempt by a lingering original script to register storage.onexecsqldone before or after should not break SQL.
  env.window.channel.registerCall('storage.onexecsqldone', () => { originalExecHandlerCalled = true; });
  const snapshot = await app.sdk.librarySnapshots.original();
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot)), { account: { userId: '42', nickname: '原版用户' } });
  assert.equal(originalExecHandlerCalled, false, '接管模式下非 NiceNCM 回调不得接管 storage.onexecsqldone');
  // Late registration by original script after NiceNCM subscribed must still route to NiceNCM.
  env.window.channel.registerCall('storage.onexecsqldone', () => { originalExecHandlerCalled = true; });
  const snapshotAgain = await app.sdk.librarySnapshots.original();
  assert.deepEqual(JSON.parse(JSON.stringify(snapshotAgain)), { account: { userId: '42', nickname: '原版用户' } });
  assert.equal(originalExecHandlerCalled, false);
});

test('歌单管理闭环：支持新建公开/隐私歌单、删除自建歌单、保护喜欢歌单与收藏/取消收藏他人歌单', async () => {
  const calls = [];
  const base = createApi();
  const env = await boot({
    api(path, params) {
      calls.push({ path, params });
      if (path === '/api/playlist/create') {
        return { code: 200, id: 9527, playlist: { id: 9527, name: params.name, privacy: Number(params.privacy), creator: { userId: 42 }, subscribed: false, trackCount: 0 } };
      }
      if (path === '/api/playlist/remove') return { code: 200 };
      if (path === '/api/playlist/subscribe' || path === '/api/playlist/unsubscribe') return { code: 200 };
      return base(path, params);
    }
  });
  const sdk = env.window.NiceNCM.sdk;
  const created = await sdk.playlists.create('深夜循环', { privacy: true });
  assert.equal(created.id, 9527);
  assert.equal(created.name, '深夜循环');
  assert.ok(calls.some(c => c.path === '/api/playlist/create' && c.params.privacy === '10'));

  await assert.rejects(() => sdk.playlists.create('   '), /nonempty string/);
  await assert.rejects(() => sdk.playlists.remove(9000), err => err.code === 'PLAYLIST_PROTECTED');

  const removed = await sdk.playlists.remove(9001);
  assert.equal(removed.removed, true);
  assert.ok(calls.some(c => c.path === '/api/playlist/remove' && c.params.ids === '[9001]'));

  assert.equal(await sdk.playlists.subscribe(8888, true), true);
  assert.equal(await sdk.playlists.subscribe(8888, false), false);
  assert.ok(calls.some(c => c.path === '/api/playlist/subscribe' && c.params.id === '8888'));
  assert.ok(calls.some(c => c.path === '/api/playlist/unsubscribe' && c.params.id === '8888'));
  const writes = env.apiRequests.filter(r => /^\/api\/playlist\//.test(r.path));
  assert.equal(writes.length, 4);
  assert.ok(writes.every(r => r.options.retryCount === 0));
  assert.ok(env.apiRequests.some(r => r.path === '/api/w/nuser/account/get' && r.options.retryCount === 3));
});

test('听歌报告可交互化：在线统计记录歌手 ID，点击报告曲目直达播放、点击歌手跳转歌手页', async () => {
  const { window } = await boot();
  let now = new Date(2026, 11, 20, 20, 0, 0).getTime();
  const saved = new Map();
  const storage = {
    getItem: k => saved.get(k) ?? null,
    setItem: (k, v) => saved.set(k, String(v)),
    removeItem: k => saved.delete(k),
    key: i => Array.from(saved.keys())[i] ?? null,
    get length() { return saved.size; }
  };
  const stats = window.NiceNCM._listening.create(storage, '42', () => now);
  stats.update({
    song: { id: 301, name: '夜航船', ar: [{ id: 8801, name: '林深' }], al: { picUrl: 'https://p1.music.126.net/a.jpg' } },
    playback: { playId: 'p1', songId: '301', status: 'playing', buffering: false }
  });
  now += 15000;
  stats.update(null);
  const period = stats.period('month', new Date(now));
  assert.equal(period.artists[0].name, '林深');
  assert.equal(period.artists[0].id, '8801');

  const played = [], openedArtists = [];
  const reportSrc = readFileSync(new URL('../themes/AppleMusic/report.js', import.meta.url), 'utf8');
  const ctx = {
    window: { NiceNCM: window.NiceNCM, localStorage: storage },
    Map, Set, Array, Object, Math, Date, Number, String, JSON
  };
  vm.runInNewContext(reportSrc, ctx);
  const main = { innerHTML: '', contains: () => false, querySelector: () => null };
  const view = ctx.createAppleReport({
    root: { activeElement: null },
    main,
    dialog: { showModal() {}, close() {}, querySelector: () => null },
    esc: s => String(s ?? ''),
    icon: () => '<svg></svg>',
    getModel: () => ({ likes: { loaded: true, ids: new Set() } }),
    getAccent: () => '#fa233b',
    isDark: () => true,
    isActive: () => true,
    isRecording: () => true,
    onPlayTrack: item => played.push(item),
    onOpenArtist: item => openedArtists.push(item)
  });
  view.setOwner('42');
  const html = view.renderHtml();
  assert.ok(html.includes('data-report-play="301"'), '报告曲目应包含点击播放属性');
  view.handleClick({ dataset: { reportPlay: '301' } });
  assert.equal(played.length, 1);
  assert.equal(played[0].id, '301');
  view.handleClick({ dataset: { report: 'artists' } });
  assert.ok(main.innerHTML.includes('data-report-artist="林深"') && main.innerHTML.includes('data-report-artist-id="8801"'), '歌手排行应包含跳转属性与歌手 ID');
  view.handleClick({ dataset: { reportArtist: '林深', reportArtistId: '8801' } });
  assert.equal(openedArtists.length, 1);
  assert.equal(openedArtists[0].name, '林深');
  assert.equal(openedArtists[0].id, '8801');
});

test('自定义快捷键支持持久化、冲突检测、录制互斥与恢复默认', async () => {
  const { window } = await boot();
  const appShortcuts = window.NiceNCM.sdk.shortcuts.app;
  assert.equal(appShortcuts.list().length, 6);
  assert.equal(appShortcuts.matches('miniPlayer', { ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, code: 'KeyM' }), true);

  // Conflict detection against controlCenter (Ctrl+Shift+P)
  assert.throws(() => appShortcuts.set('miniPlayer', { ctrl: true, shift: true, alt: false, meta: false, code: 'KeyP' }), /已被/);
  // Reject bare letter without modifier
  assert.throws(() => appShortcuts.set('miniPlayer', { ctrl: false, shift: false, alt: false, meta: false, code: 'KeyM' }), /修饰键/);

  // Custom binding & persistence
  let notified = 0;
  const unsub = appShortcuts.subscribe(() => { notified++; });
  appShortcuts.set('miniPlayer', { ctrl: true, alt: true, shift: false, meta: false, code: 'KeyK' });
  assert.equal(notified, 1);
  assert.equal(appShortcuts.formatBinding(appShortcuts.get('miniPlayer')), 'Ctrl + Alt + K');
  assert.equal(appShortcuts.matches('miniPlayer', { ctrlKey: true, altKey: true, shiftKey: false, metaKey: false, code: 'KeyK' }), true);
  assert.equal(appShortcuts.matches('miniPlayer', { ctrlKey: true, shiftKey: true, altKey: false, metaKey: false, code: 'KeyM' }), false);

  // Capturing suppresses normal matching
  appShortcuts.setCapturing(true);
  assert.equal(appShortcuts.matches('miniPlayer', { ctrlKey: true, altKey: true, shiftKey: false, metaKey: false, code: 'KeyK' }), false);
  appShortcuts.setCapturing(false);

  // Clear and resetAll
  appShortcuts.set('desktopLyrics', null);
  assert.equal(appShortcuts.get('desktopLyrics'), null);
  appShortcuts.resetAll();
  assert.equal(appShortcuts.formatBinding(appShortcuts.get('miniPlayer')), 'Ctrl + Shift + M');
  assert.equal(appShortcuts.formatBinding(appShortcuts.get('desktopLyrics')), 'Ctrl + Shift + L');
  unsub();
});

test('SDK v1.0 公开契约：暴露只读 sdk.listening 与 sdk.recentTracks 且标记 apiContractVersion', async () => {
  const { window } = await boot();
  const sdk = window.NiceNCM.sdk;
  assert.equal(sdk.apiContractVersion, '1.0');
  assert.equal(typeof sdk.listening.open, 'function');
  assert.equal(typeof sdk.listening.dayKey, 'function');
  assert.equal(typeof sdk.listening.bounds, 'function');
  assert.equal(typeof sdk.recentTracks.list, 'function');

  const view = sdk.listening.open('guest');
  assert.equal(typeof view.period, 'function');
  assert.equal(typeof view.history, 'function');
  assert.equal('clear' in view, false, '公开只读听歌统计接口不应暴露 clear');
  assert.equal(view.period('month', new Date()).ms, 0);
  assert.equal(sdk.recentTracks.list('guest').length, 0);
});

test('initAegis 持续返回非 0 但 aegisEncrypt 实际可用时，会探测加密成功并复用就绪态', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  let initCalls = 0, encryptCalls = 0;
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.initAegis') {
      initCalls++;
      Promise.resolve().then(() => callback({ errorCode: 2 }));
      return;
    }
    if (name === 'network.aegisEncrypt') encryptCalls++;
    return originalCall.call(this, name, callback, args);
  };
  const first = await app.sdk.account.getCurrent();
  assert.equal(first.userId, '42');
  assert.equal(initCalls, 3, '瞬态重试耗尽后才直接探测 aegisEncrypt');
  assert.equal(encryptCalls, 1);

  const second = await app.sdk.account.getCurrent();
  assert.equal(second.userId, '42');
  assert.equal(initCalls, 3, '探测成功后复用就绪态，不再重复 initAegis');
  assert.equal(encryptCalls, 2);
});

test('Aegis 不可用时自动降级到原生 serialData + /eapi/ 并在冷却期内跳过重复初始化', async () => {
  const env = await boot({
    cookies: {
      MUSIC_U: 'secret-session-cookie',
      MUSIC_A: 'secret-anon-cookie',
      __csrf: 'secret-csrf-token',
      appver: '3.1.46.205697',
      deviceId: 'device-123',
      osver: 'Microsoft-Windows-11'
    }
  });
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  let initCalls = 0;
  const serialCalls = [];
  const fetchRequests = [];
  env.window.channel.serialData = ([path, payloadJson]) => {
    serialCalls.push({ path, payload: JSON.parse(payloadJson) });
    return 'EAPI_HEX_TOKEN';
  };
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.initAegis') {
      initCalls++;
      Promise.resolve().then(() => callback({ errorCode: -5 }));
      return;
    }
    if (name === 'network.aegisEncrypt') {
      Promise.resolve().then(() => callback({ errorCode: 1002, encryptedBody: '' }));
      return;
    }
    if (name === 'os.getADDeviceID') {
      assert.equal(args.length, 0, 'os.getADDeviceID 应以空参数数组调用');
      Promise.resolve().then(() => callback('client-sign-fixture'));
      return;
    }
    if (name === 'network.fetch') {
      const options = args[0] || {};
      fetchRequests.push(options);
      if (options.url && options.url.includes('/eapi/')) {
        Promise.resolve().then(() => callback({
          code: 0, status: 200,
          blob: JSON.stringify({ code: 200, account: { id: 42 }, profile: { userId: 42, nickname: '降级用户' } })
        }));
        return;
      }
    }
    return originalCall.call(this, name, callback, args);
  };

  const first = await app.sdk.account.getCurrent();
  assert.equal(first.userId, '42');
  assert.equal(first.profile.nickname, '降级用户');
  assert.equal(serialCalls.length, 1);
  assert.equal(serialCalls[0].path, '/api/w/nuser/account/get');
  const header = JSON.parse(serialCalls[0].payload.header);
  assert.equal(header.os, 'pc');
  assert.equal(header.appver, '3.1.46.205697');
  assert.equal(header.deviceId, 'device-123');
  assert.equal(header.clientSign, 'client-sign-fixture');
  assert.equal('MUSIC_U' in header, false, 'eapi header 不应携带 MUSIC_U');
  assert.equal('MUSIC_A' in header, false, 'eapi header 不应携带 MUSIC_A');
  assert.equal('__csrf' in header, false, 'eapi header 不应携带 __csrf');
  assert.equal(fetchRequests.length, 1);
  assert.match(fetchRequests[0].url, /^https:\/\/interfacepc\.music\.163\.com\/eapi\/w\/nuser\/account\/get$/);
  assert.equal(fetchRequests[0].isXeapi, false);
  assert.equal(fetchRequests[0].isDecrypt, true);
  assert.equal(fetchRequests[0].body, 'params=EAPI_HEX_TOKEN');

  const initCallsBeforeSecond = initCalls;
  const second = await app.sdk.account.getCurrent();
  assert.equal(second.userId, '42');
  assert.equal(initCalls, initCallsBeforeSecond, '降级冷却期内直接走 /eapi/，不重复触发失败的 initAegis');
  assert.equal(serialCalls.length, 2);
});

test('Aegis 失败且缺少 serialData 回退时仍抛出带错误码的 NETWORK_INIT_FAILED', async () => {
  const env = await boot();
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.initAegis') {
      Promise.resolve().then(() => callback({ errorCode: -7 }));
      return;
    }
    if (name === 'network.aegisEncrypt') {
      Promise.resolve().then(() => callback({ errorCode: 1002, encryptedBody: '' }));
      return;
    }
    return originalCall.call(this, name, callback, args);
  };
  await assert.rejects(
    app.sdk.account.getCurrent(),
    error => error && error.code === 'NETWORK_INIT_FAILED' && /desktop network initialization failed \(code -7\)/.test(error.message)
  );
});

test('收到原生 network.onEncryptStateChange 降级事件切到 /eapi/，恢复 NORMAL 后自动切回 /xeapi/', async () => {
  const env = await boot({ cookies: { appver: '3.1.46.205697', deviceId: 'dev-1' } });
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  const fetchUrls = [];
  env.window.channel.serialData = () => 'EAPI_STATE_TOKEN';
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.fetch') {
      const options = args[0] || {};
      fetchUrls.push({ url: options.url, isXeapi: options.isXeapi });
      if (options.url && options.url.includes('/eapi/')) {
        Promise.resolve().then(() => callback({
          code: 0, status: 200,
          blob: JSON.stringify({ code: 200, account: { id: 42 }, profile: { userId: 42, nickname: '原版' } })
        }));
        return;
      }
    }
    return originalCall.call(this, name, callback, args);
  };

  await app.sdk.account.getCurrent();
  assert.equal(fetchUrls[0].isXeapi, true);

  env.emit('network.onEncryptStateChange', 1, 'encrypt_empty');
  await app.sdk.account.getCurrent();
  assert.equal(fetchUrls[1].isXeapi, false);
  assert.match(fetchUrls[1].url, /\/eapi\/w\/nuser\/account\/get$/);

  env.emit('network.onEncryptStateChange', 0, 'recovered');
  await app.sdk.account.getCurrent();
  assert.equal(fetchUrls[2].isXeapi, true);
  assert.match(fetchUrls[2].url, /\/xeapi\/w\/nuser\/account\/get$/);
});

test('只读接口 /xeapi/ 请求失败时回退 /eapi/，写操作接口不触发二次重放', async () => {
  const env = await boot({ cookies: { appver: '3.1.46.205697', deviceId: 'dev-2' } });
  const app = env.window.NiceNCM;
  app._entry = Object.freeze({
    active: true, mode: 'spotify',
    storage: { downloadDir: 'C:\\Music', capacity: '1024', cacheDir: 'C:\\Cache' }
  });
  const seen = [];
  env.window.channel.serialData = () => 'EAPI_RETRY_TOKEN';
  const originalCall = env.window.channel.call;
  env.window.channel.call = function (name, callback, args) {
    if (name === 'network.fetch') {
      const options = args[0] || {};
      seen.push({ url: options.url, isXeapi: options.isXeapi });
      if (options.url && options.url.includes('/xeapi/playlist/create')) {
        Promise.resolve().then(() => callback({ code: -1, status: 502, blob: '' }));
        return;
      }
      if (options.url && options.url.includes('/xeapi/search/hot/detail')) {
        Promise.resolve().then(() => callback({ code: -1, status: 500, blob: '' }));
        return;
      }
      if (options.url && options.url.includes('/eapi/search/hot/detail')) {
        Promise.resolve().then(() => callback({
          code: 0, status: 200,
          blob: JSON.stringify({ code: 200, data: [{ searchWord: '热歌' }] })
        }));
        return;
      }
    }
    return originalCall.call(this, name, callback, args);
  };

  await assert.rejects(app.sdk.playlists.create('新歌单'), error => error && error.code === 'NETWORK_ERROR');
  assert.equal(seen.filter(item => item.url.includes('/eapi/playlist/create')).length, 0, '写接口失败不应重放 /eapi/');

  const hot = await app.sdk.songs.hotSearches();
  assert.deepEqual(Array.from(hot), ['热歌']);
  assert.equal(seen.filter(item => item.url.includes('/xeapi/search/hot/detail')).length, 1);
  assert.equal(seen.filter(item => item.url.includes('/eapi/search/hot/detail')).length, 1);
});

test('Apple Music 侧栏预烘焙封面，沉浸歌词独立限帧渲染液态背景并节流逐词重绘', async () => {
  const stylesSrc = readFileSync(new URL('../themes/AppleMusic/stage-styles.js', import.meta.url), 'utf8');
  const liquidSrc = readFileSync(new URL('../themes/AppleMusic/liquid.js', import.meta.url), 'utf8');
  const stageSrc = readFileSync(new URL('../themes/AppleMusic/stage.js', import.meta.url), 'utf8');
  const styleCtx = {};
  vm.runInNewContext(stylesSrc + '\nthis.css = appleStageStyles;', styleCtx);
  const css = styleCtx.css;

  assert.equal(/\.fog[^{]*\{[^}]*filter:/i.test(css), false, '背景 .fog 不应使用运行时 CSS filter');
  assert.equal(/blur\(5\.4vw\)/i.test(css), false, '不应存在全屏实时大半径 blur(5.4vw)');
  assert.equal(/\.verse[^{]*\{[^}]*filter:\s*blur\(/i.test(css), false, '歌词行不应挂载实时 filter: blur');
  assert.equal(/filter:\s*var\(--glow/i.test(css), false, '逐词高亮不应使用动态 filter: drop-shadow');
  assert.match(css, /\.am\.immersive>section \.halo\{display:none\}/, '全屏时应隐藏后台 .halo 模糊层');
  assert.match(css, /\.am\.immersive>section \.row\.current \.index \.eq svg\{animation:none\}/, '全屏时应暂停后台均衡器动画');
  assert.match(css, /\.immersive \.stage-tools button\{[^}]*backdrop-filter:none/, '全屏工具按钮应关闭多余 backdrop-filter');
  assert.equal(/\.immersive \.extras button\{[^}]*backdrop-filter/i.test(css), false, '全屏右下角按钮不应使用 backdrop-filter');
  assert.match(css, /\.no-haze \.fog :is\(canvas,img\),\.no-blur \.fog :is\(canvas,img\)\{animation-play-state:paused\}/, '背景强度或模糊度为 0 时应暂停背景动画');
  assert.match(css, /@keyframes ambientBase\{/, '底层流动幕布应具备独立关键帧动画');
  assert.match(css, /@keyframes ambientOrbA\{/, '第二层流光光团应具备独立关键帧动画');
  assert.match(css, /@keyframes ambientOrbB\{/, '第三层流光光团应具备独立反向关键帧动画');

  function makeClassList(initial = []) {
    const set = new Set(initial);
    return {
      add(...names) { names.forEach(n => set.add(n)); },
      remove(...names) { names.forEach(n => set.delete(n)); },
      contains(name) { return set.has(name); },
      toggle(name, force) {
        if (force === undefined) {
          if (set.has(name)) { set.delete(name); return false; }
          set.add(name); return true;
        }
        if (force) set.add(name); else set.delete(name);
        return !!force;
      }
    };
  }
  function makeStyle() {
    const map = new Map();
    return {
      setProperty(k, v) { map.set(k, String(v)); },
      getPropertyValue(k) { return map.get(k) || ''; },
      removeProperty(k) { map.delete(k); },
      _map: map
    };
  }
  const drawCalls = [], filterHistory = [], loadedUrls = [], compositeHistory = [], angles = [];
  function makeElement(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      classList: makeClassList(),
      style: makeStyle(),
      children: [],
      dataset: {},
      attributes: new Map(),
      hidden: false,
      scrollTop: 0,
      clientHeight: 600,
      offsetTop: 100,
      offsetHeight: 60,
      firstElementChild: null,
      previousElementSibling: null,
      _html: '',
      set innerHTML(v) {
        this._html = String(v);
        this.firstElementChild = v ? { tagName: 'SPAN' } : null;
      },
      get innerHTML() { return this._html; },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      addEventListener() {},
      removeEventListener() {},
      focus() {},
      matches() { return false; },
      remove() {
        if (!this._parent) return;
        const idx = this._parent.children.indexOf(this);
        if (idx >= 0) this._parent.children.splice(idx, 1);
        this._parent._syncLinks();
      },
      _syncLinks() {
        this.firstElementChild = this.children[0] || null;
        this.children.forEach((c, i) => { c.previousElementSibling = i > 0 ? this.children[i - 1] : null; });
      },
      append(...items) {
        for (const item of items) {
          item._parent = this;
          this.children.push(item);
        }
        this._syncLinks();
      },
      querySelectorAll(sel) {
        if (sel === 'canvas') return this.children.filter(c => c.tagName === 'CANVAS');
        if (sel === '.verse') return this._verseNodes || [];
        if (sel === '.syllable') return this._syllables || [];
        return [];
      }
    };
    if (tag === 'canvas') {
      el.width = 0; el.height = 0;
      const ctx = {
        canvas: el, save() {}, restore() {}, setTransform() {}, translate() {},
        beginPath() {}, arc() {}, clip() {}, rotate(angle) { angles.push(angle); },
        _filter: 'none',
        _gco: 'source-over',
        fillStyle: '',
        get filter() { return this._filter; },
        set filter(v) { this._filter = v; filterHistory.push(v); },
        get globalCompositeOperation() { return this._gco; },
        set globalCompositeOperation(v) { this._gco = v; compositeHistory.push(v); },
        createRadialGradient() { return { addColorStop() {} }; },
        fillRect() {},
        clearRect() {},
        drawImage(...args) { drawCalls.push({ width: el.width, height: el.height, args }); }
      };
      el.getContext = type => (type === '2d' ? ctx : null);
    }
    return el;
  }

  let now = 1000, rafId = 0;
  const rafQueue = new Map();
  class FakeImage {
    constructor() { this.naturalWidth = 128; this.naturalHeight = 128; }
    set src(url) {
      this._src = url;
      loadedUrls.push(url);
      if (this.onload) this.onload();
    }
    get src() { return this._src; }
  }
  let fullscreenChanged, visibilityChanged, motionChanged;
  const media = {
    matches: false,
    addEventListener(key, fn) { if (key === 'change') motionChanged = fn; },
    removeEventListener(key, fn) { if (fn === motionChanged) motionChanged = null; }
  };
  const doc = {
    hidden: false,
    createElement: makeElement,
    addEventListener(key, fn) {
      if (key === 'fullscreenchange') fullscreenChanged = fn;
      if (key === 'visibilitychange') visibilityChanged = fn;
    },
    removeEventListener() {},
    async exitFullscreen() { root.fullscreenElement = null; fullscreenChanged(); }
  };
  const app = Object.assign(makeElement('div'), { ownerDocument: doc, async requestFullscreen() { root.fullscreenElement = app; fullscreenChanged(); } });
  const stageEl = makeElement('div'), scrollEl = makeElement('div'), artEl = makeElement('div');
  const ambientEl = makeElement('div'), fullEl = makeElement('button'), collapseEl = makeElement('button');
  const transEl = makeElement('button'), lyricsBtn = makeElement('button');
  const asideEl = makeElement('aside'), sectionEl = makeElement('section'), toolsEl = makeElement('div'), stageToolsEl = makeElement('div');
  const syllable = makeElement('span');
  const line0 = Object.assign(makeElement('button'), { _syllables: [syllable], offsetTop: 120, offsetHeight: 48 });
  const line1 = Object.assign(makeElement('button'), { _syllables: [], offsetTop: 200, offsetHeight: 48 });
  scrollEl._verseNodes = [line0, line1];

  const bySel = {
    '.stage': stageEl, '.verses': scrollEl, '.sleeve': artEl, '.ambient': ambientEl,
    '#full': fullEl, '#collapse': collapseEl, '#translation': transEl, '#lyrics': lyricsBtn,
    'aside': asideEl, 'section': sectionEl, '.tools': toolsEl, '.stage-tools': stageToolsEl
  };
  const root = { fullscreenElement: null, querySelector: sel => bySel[sel] || null };

  let lyricsListener = null, settingsListener = null;
  let currentPrefs = { motion: true, ambientBlur: 0, haze: 42, wordGlow: true, autoScroll: true, lyricsDisplay: 'translation', lyricsSize: 100 };
  let playerState = {
    song: { id: 1, name: 'Test', al: { picUrl: 'https://p1.music.126.net/cover.jpg' } },
    playback: { status: 'playing', current: 0.2 }
  };
  const stageCtx = {
    window: { matchMedia: () => media, NiceNCM: { _lyricCard: { mount: () => ({update() {}, dispose() {}}) } } },
    performance: { now: () => now },
    requestAnimationFrame: fn => { const id = ++rafId; rafQueue.set(id, fn); return id; },
    cancelAnimationFrame: id => { rafQueue.delete(id); },
    ResizeObserver: class { observe() {} disconnect() {} },
    Image: FakeImage,
    setTimeout, clearTimeout, Math, Number, String, Array, WeakMap, Object
  };
  vm.runInNewContext(liquidSrc + '\n' + stageSrc, stageCtx);

  const stage = stageCtx.createAppleStage({
    app, root,
    controls: { setFullscreenFrame() {} },
    music: {
      player: { getState: () => playerState, seek: () => Promise.resolve() },
      lyrics: { subscribe: fn => { lyricsListener = fn; return () => {}; }, setVisible() {} }
    },
    presentation: { songInfo: (song, size) => ({ coverUrl: `https://p1.music.126.net/cover.jpg?param=${size}y${size}` }) },
    esc: s => String(s ?? ''),
    cover: url => `<img>${url}`,
    notice() {},
    settings: {
      get: () => currentPrefs,
      set(k, v) { currentPrefs = { ...currentPrefs, [k]: v }; settingsListener?.(); },
      subscribe: fn => { settingsListener = fn; return () => {}; }
    }
  });

  lyricsListener({
    synced: true,
    lines: [
      { time: 0, text: 'hello', words: [{ time: 0, endTime: 1, text: 'hello' }] },
      { time: 2, text: 'world' }
    ]
  });
  stage.show(true);

  assert.equal(stageEl.classList.contains('no-blur'), true, '默认关闭背景高斯模糊时应标记 no-blur');
  assert.equal(loadedUrls.length, 0, '默认关闭背景高斯模糊时不应加载封面图');
  assert.equal(ambientEl.children.length, 0, '默认关闭背景高斯模糊时不应创建 .fog 画布层');
  assert.equal(syllable.style.getPropertyValue('--sung'), '20%', '首次同步应立即更新逐词进度');
  assert.equal(syllable.style.getPropertyValue('--glow'), '', '不应再设置逐帧动态 --glow 滤镜');

  // Enable ambientBlur=50 -> pre-bakes 14px blur onto 3 small static canvases
  currentPrefs = { ...currentPrefs, ambientBlur: 50 };
  settingsListener();
  assert.equal(stageEl.classList.contains('no-blur'), false, '开启背景高斯模糊后应移除 no-blur');
  assert.equal(loadedUrls.length, 1, '开启模糊后应加载 128px 封面用于离屏预模糊');
  assert.ok(filterHistory.some(f => f.includes('blur(14px)')), '50% 模糊度应在离屏 canvas 上烘焙 14px 模糊');
  const fog = ambientEl.children[0];
  assert.equal(fog.querySelectorAll('canvas').length, 3, '背景应包含 3 个预烘焙静态小画布');
  assert.equal(fog.classList.contains('ready'), true, '预烘焙完成后应标记 ready');
  assert.equal(drawCalls.length, 4, '应执行 1 次离屏烘焙 + 3 次静态纹理拷贝');
  const layerCrops = drawCalls.slice(1).map(c => c.args.slice(1, 5).join(','));
  assert.equal(new Set(layerCrops).size, 3, '三层预烘焙画布应采样封面不同区域以增强流动色彩对比');
  assert.equal(compositeHistory.filter(op => op === 'destination-in').length, 2, '两层流光光团应在离屏烘焙阶段执行径向羽化');
  assert.equal(compositeHistory[compositeHistory.length - 1], 'source-over', '羽化结束后应恢复默认合成模式');

  // Adjust ambientBlur=100 -> updates blur radius to 24px
  currentPrefs = { ...currentPrefs, ambientBlur: 100 };
  settingsListener();
  assert.ok(filterHistory.some(f => f.includes('blur(24px)')), '100% 模糊度应动态更新为 24px 离屏模糊');

  // High-refresh frame within 16ms should be skipped by rAF throttle
  now += 16;
  const firstCb = [...rafQueue.values()][0];
  rafQueue.clear();
  firstCb(now);
  assert.equal(syllable.style.getPropertyValue('--sung'), '20%', '16ms 内的高刷帧应跳过重绘');

  // After >= 32ms total interval, progress updates cleanly
  now += 24;
  const secondCb = [...rafQueue.values()][0];
  rafQueue.clear();
  secondCb(now);
  assert.equal(syllable.style.getPropertyValue('--sung'), '24%', '超过节流间隔后应平滑更新逐词进度');

  // preview() updates active line without throwing ReferenceError
  stage.preview(2.1);
  assert.equal(line1.classList.contains('singing'), true, 'preview 应正确切换到目标歌词行');

  // The immersive surface runs without timed words and never scales with display DPI.
  playerState.playback.current = 2.1;
  stageEl.clientWidth = 3840;
  stageEl.clientHeight = 2160;
  stage.show(true, true);
  const surface = ambientEl.children.at(-1).children.at(-1);
  assert.equal(surface.className, 'liquid');
  assert.deepEqual([surface.width, surface.height], [144, 81]);
  assert.ok(angles.some(v => v < 0) && angles.some(v => v > 0), '两个方向的局部扭曲');
  const firstAngles = angles.splice(0);
  function step(delta) {
    now += delta;
    assert.equal(rafQueue.size, 1);
    const [callback] = rafQueue.values();
    rafQueue.clear();
    callback(now);
  }
  step(16);
  step(16);
  assert.equal(angles.length, 0, '高刷屏上不应随每个刷新周期绘制');
  step(18);
  assert.notDeepEqual(angles, firstAngles);
  assert.equal(angles.length, firstAngles.length);
  assert.equal(loadedUrls.length, 2, '展开舞台和动画帧复用侧栏纹理');
  for (const change of [{status:'paused'}, {status:'playing',buffering:true}, {buffering:false}]) {
    Object.assign(playerState.playback, change);
    stage.sync(playerState);
    assert.equal(rafQueue.size, change.buffering === false ? 1 : 0);
  }
  doc.hidden = true; visibilityChanged();
  assert.equal(rafQueue.size, 0);
  doc.hidden = false; visibilityChanged();
  assert.equal(rafQueue.size, 1);
  media.matches = true; motionChanged();
  assert.equal(rafQueue.size, 0);
  media.matches = false; motionChanged();
  currentPrefs.motion = false; settingsListener();
  assert.equal(rafQueue.size, 0);
  currentPrefs.motion = true; settingsListener();
  assert.equal(rafQueue.size, 1);
  stage.show(true, false);
  assert.equal(rafQueue.size, 0, '侧栏不运行液态渲染循环');
  stage.show(true, true);
  assert.equal(rafQueue.size, 1);

  // Turn ambientBlur back to 0 -> clears .fog layers cleanly
  currentPrefs = { ...currentPrefs, ambientBlur: 0 };
  settingsListener();
  assert.equal(stageEl.classList.contains('no-blur'), true, '关闭背景高斯模糊时应重新标记 no-blur');
  assert.equal(ambientEl.children.length, 0, '关闭背景高斯模糊后应清空 .fog 节点');
  assert.equal(rafQueue.size, 0);

  // haze=0 pauses ambient animation via .no-haze
  currentPrefs = { ...currentPrefs, ambientBlur: 50, haze: 0 };
  settingsListener();
  assert.equal(stageEl.classList.contains('no-haze'), true, '背景强度为 0 时应添加 no-haze 类');
  assert.equal(ambientEl.children.length, 0, '背景强度为 0 时不应渲染 .fog 节点');

  stage.show(true, true);
  assert.equal(stage.fullscreen(), false);
  assert.equal(sectionEl.inert, true);
  await fullEl.onclick();
  assert.equal(stage.fullscreen(), true);
  assert.equal(fullEl.title, '退出全屏');
  await artEl.ondblclick();
  assert.equal(stage.fullscreen(), false);
  assert.equal(fullEl.title, '进入全屏');
  assert.equal(app.classList.contains('immersive'), true);
  collapseEl.onclick();
  assert.equal(sectionEl.inert, false);
  assert.equal(app.classList.contains('immersive'), false);

  currentPrefs.haze = 42; settingsListener();
  stage.show(true, true);
  assert.equal(rafQueue.size, 1);
  stage.dispose();
  assert.equal(rafQueue.size, 0);
  assert.equal(motionChanged, null);
});
