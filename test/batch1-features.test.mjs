import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { createSdkEnvironment } from './helpers/sdk-environment.mjs';

function makeSong(id, name = '测试曲目') {
  return {
    id: String(id),
    name,
    dt: 180000,
    ar: [{ id: 10, name: '测试歌手' }],
    al: { id: 20, name: '测试专辑', picUrl: 'https://p1.music.126.net/test.jpg' }
  };
}

function makeWebStorage(initial = {}) {
  const map = new Map(Object.entries(initial).map(([k, v]) => [k, String(v)]));
  return {
    get length() { return map.size; },
    key: i => Array.from(map.keys())[i] ?? null,
    getItem: k => map.has(String(k)) ? map.get(String(k)) : null,
    setItem: (k, v) => map.set(String(k), String(v)),
    removeItem: k => map.delete(String(k)),
    clear: () => map.clear()
  };
}

test('睡眠定时器支持倒计时暂停、播完本曲截停防漏音与取消保护', async () => {
  const env = createSdkEnvironment();
  const app = env.window.NiceNCM;
  await app.start();

  let pausedCount = 0;
  let stoppedCount = 0;
  let playState = {
    song: makeSong(101),
    loading: false,
    playback: { status: 'playing', pendingStatus: null, current: 10, duration: 180 }
  };
  const fakePlayer = {
    getState: () => playState,
    pause: async () => { pausedCount++; playState = { ...playState, playback: { ...playState.playback, status: 'paused' } }; },
    stop: async () => { stoppedCount++; playState = { ...playState, loading: false, playback: { ...playState.playback, status: 'idle' } }; }
  };

  const scheduled = [];
  let nextId = 1;
  env.window.setTimeout = (fn, ms) => { const id = nextId++; scheduled.push({ id, fn, ms, cleared: false }); return id; };
  env.window.clearTimeout = id => { const item = scheduled.find(x => x.id === id); if (item) item.cleared = true; };
  env.window.setInterval = () => nextId++;
  env.window.clearInterval = () => {};

  const timer = app._createSleepTimer(fakePlayer);
  assert.throws(() => timer.startMinutes(0), { name: 'RangeError' });
  assert.throws(() => timer.startMinutes(481), { name: 'RangeError' });

  // 1. Standard countdown expires and pauses immediately.
  timer.startMinutes(15, { afterCurrentTrack: false });
  assert.equal(timer.getState().mode, 'countdown');
  assert.equal(timer.getState().active, true);
  assert.equal(timer.consumeAutoAdvance(), true);
  scheduled.at(-1).fn();
  assert.equal(pausedCount, 1);
  assert.equal(timer.getState().mode, 'off');

  // 2. Countdown with afterCurrentTrack transitions to afterTrack instead of cutting off mid-song.
  playState = { ...playState, playback: { ...playState.playback, status: 'playing' } };
  timer.startMinutes(30, { afterCurrentTrack: true });
  scheduled.at(-1).fn();
  assert.equal(pausedCount, 1, '开启播完本曲时倒计时结束不立即中断播放');
  assert.equal(timer.getState().mode, 'afterTrack');
  assert.equal(timer.consumeAutoAdvance(), false, '曲目播完瞬间拦截自动切下一首');
  assert.equal(timer.getState().mode, 'off');
  assert.equal(timer.consumeAutoAdvance(), true, '拦截一次后恢复正常自动切歌');

  // 3. Direct after-track mode and cancellation must not pollute subsequent countdown preference.
  timer.startAfterCurrentTrack();
  assert.equal(timer.getState().mode, 'afterTrack');
  timer.cancel();
  assert.equal(timer.getState().mode, 'off');
  assert.equal(timer.consumeAutoAdvance(), true);

  playState = { ...playState, loading: false, playback: { ...playState.playback, status: 'playing' } };
  timer.startMinutes(10);
  assert.equal(timer.getState().afterCurrentTrack, false, '单独启停播完本曲后不应污染后续倒计时默认行为');
  scheduled.at(-1).fn();
  assert.equal(pausedCount, 2, '未开启播完本曲时倒计时结束立即暂停');

  // 3b. Disabling afterCurrentTrack after countdown already rolled into afterTrack pauses immediately.
  playState = { ...playState, loading: false, playback: { ...playState.playback, status: 'playing' } };
  timer.startMinutes(10, { afterCurrentTrack: true });
  scheduled.at(-1).fn();
  assert.equal(timer.getState().mode, 'afterTrack');
  timer.setAfterCurrentTrack(false);
  assert.equal(pausedCount, 3, '倒计时已转入播完本曲后取消勾选应立即执行暂停');
  assert.equal(timer.getState().mode, 'off');

  // 4. Loading track stops cleanly on expiry.
  playState = { ...playState, loading: true, playback: { ...playState.playback, status: 'loading' } };
  timer.startMinutes(10);
  scheduled.at(-1).fn();
  assert.equal(stoppedCount, 1);
  timer.dispose();
});

test('歌词会话支持按曲目记忆偏移量、零请求实时平移、跨会话同步与手动切源', async () => {
  const source = readFileSync(new URL('../src/sdk/lyrics.js', import.meta.url), 'utf8');
  const storage = makeWebStorage();
  const onlineSong = makeSong(8881, '夜航星');
  const localSong = {
    id: 'local:c%3A%5Cmusic%5Cdemo.flac',
    localPath: 'C:\\Music\\demo.flac',
    name: '本地清唱',
    ar: [{ name: '歌手' }],
    al: { name: '专辑' },
    dt: 180000
  };
  let neteaseCalls = 0;
  let amllCalls = 0;
  let lrclibCalls = 0;

  const ns = {
    sdk: {
      songs: {
        async getLyrics(target) {
          neteaseCalls++;
          if (typeof target === 'object' && target.localPath) {
            return { lines: [{ time: 2, text: '本地首句' }], synced: true };
          }
          return { lines: [{ time: 3, text: '网易云首句' }, { time: 7, text: '网易云次句' }], synced: true };
        }
      },
      localMusic: { isLocal: s => !!s?.localPath }
    }
  };
  const win = { NiceNCM: ns, localStorage: storage };
  vm.runInNewContext(source, {
    window: win, URL, AbortController, setTimeout, clearTimeout,
    fetch: async url => {
      lrclibCalls++;
      assert.match(String(url), /lrclib\.net/);
      return new Response(JSON.stringify({
        trackName: '夜航星', artistName: '测试歌手', albumName: '测试专辑', duration: 180,
        syncedLyrics: '[00:04.00]LRCLIB首句\n[00:08.00]LRCLIB次句'
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  });
  ns._ttml = {
    fetch: async () => {
      amllCalls++;
      return [{ startTime: 5000, endTime: 9000, words: [{ word: 'AMLL首句', startTime: 5000, endTime: 9000 }] }];
    }
  };

  const listeners = new Set();
  let current = Object.freeze({ song: onlineSong, playback: { duration: 180, current: 0, status: 'playing' } });
  const player = {
    getState: () => current,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
  const setSong = song => {
    current = Object.freeze({ song, playback: { duration: 180, current: 0, status: 'playing' } });
    for (const fn of listeners) fn(current);
  };
  const waitForState = (session, predicate) => new Promise((resolve, reject) => {
    const deadline = setTimeout(() => { off(); reject(new Error('lyric state timed out')); }, 1500);
    let off = () => {};
    off = session.subscribe(st => {
      if (!predicate(st)) return;
      clearTimeout(deadline);
      queueMicrotask(() => off());
      resolve(st);
    });
  });

  const sessionA = ns._lyricSession.createSession(player);
  const sessionB = ns._lyricSession.createSession(player);
  sessionA.setVisible(true);
  sessionB.setVisible(true);
  const initialDoc = await waitForState(sessionA, st => st.status === 'ready');
  assert.equal(initialDoc.source, 'AMLL TTML DB');
  assert.equal(initialDoc.lines[0].time, 5);

  // Offset nudging shifts timestamps immediately without re-fetching and syncs across sibling sessions.
  const callsBeforeNudge = amllCalls + neteaseCalls + lrclibCalls;
  sessionA.nudgeOffset(-500);
  assert.equal(sessionA.getState().offsetMs, -500);
  assert.equal(sessionA.getState().lines[0].time, 4.5);
  assert.equal(sessionA.getState().timedLines[0].startTime, 4500);
  assert.equal(sessionB.getState().offsetMs, -500);
  assert.equal(sessionB.getState().lines[0].time, 4.5);
  assert.equal(amllCalls + neteaseCalls + lrclibCalls, callsBeforeNudge, '微调偏移不触发额外网络请求');

  // Switch manually to NetEase and then LRCLIB.
  const neteaseReady = waitForState(sessionA, st => st.status === 'ready' && st.source === '网易云音乐');
  sessionA.setPreferredSource('netease');
  const neteaseDoc = await neteaseReady;
  assert.equal(neteaseDoc.lines[0].text, '网易云首句');
  assert.equal(neteaseDoc.lines[0].time, 2.5, '切源后保留已记住的偏移量');

  const lrclibReady = waitForState(sessionA, st => st.status === 'ready' && st.source === 'LRCLIB');
  sessionA.setPreferredSource('lrclib');
  const lrclibDoc = await lrclibReady;
  assert.equal(lrclibDoc.lines[0].text, 'LRCLIB首句');
  assert.equal(lrclibDoc.lines[0].time, 3.5);

  // Local song adjustments must never persist local paths to localStorage.
  setSong(localSong);
  await waitForState(sessionA, st => st.status === 'ready' && st.song === localSong);
  sessionA.setOffset(1000);
  const storedRaw = storage.getItem('NiceNCM.lyricAdjust.v1') || '';
  assert.ok(!storedRaw.includes('Music') && !storedRaw.includes('demo.flac'), '本地路径绝不写入 localStorage');

  // Resetting online song clears its persisted record cleanly.
  setSong(onlineSong);
  await waitForState(sessionA, st => st.status === 'ready' && st.song === onlineSong);
  sessionA.resetAdjustments();
  const cleaned = JSON.parse(storage.getItem('NiceNCM.lyricAdjust.v1') || '{}');
  assert.equal(cleaned['8881'], undefined);

  sessionA.dispose();
  sessionB.dispose();
});

test('配置与听歌报告备份严格遵守白名单，支持按模块导出/导入并拒绝畸形或恶意数据', async () => {
  const env = createSdkEnvironment();
  const app = env.window.NiceNCM;
  await app.start();
  const backup = app._backup;
  assert.ok(backup, '已注册 _backup 模块');

  const source = makeWebStorage({
    'NiceNCM.panel.settings': JSON.stringify({ theme: 'dark', highlight: true }),
    'nicencm.theme-settings.v1.apple': JSON.stringify({ accent: 'rose' }),
    'NiceNCM.shortcuts.v1': JSON.stringify({ prevTrack: 'Ctrl+Alt+Left' }),
    'NiceNCM.customCss.v1': '.am { --accent: #ff6b9d; }',
    'NiceNCM.apple.pins.42': JSON.stringify([{ id: '1', name: '常听' }]),
    'nicencm.listening.v1.42.2026-12': JSON.stringify({ totalMs: 120000 }),
    'nicencm.spotify.42.recent': JSON.stringify([{ id: '1', name: '歌' }]),
    'MUSIC_U': 'secret-cookie-value',
    'setting': '{"unrelated":true}'
  });

  const exported = backup.exportBackup(source, undefined, { appVersion: '1.2.0' });
  const serialized = JSON.stringify(exported);
  assert.ok(!serialized.includes('MUSIC_U') && !serialized.includes('secret-cookie-value'), '不导出敏感凭据');
  assert.ok(!serialized.includes('"setting"'), '不导出网易云原生配置');
  assert.equal(exported.entryCount, 7);

  const emptyExport = backup.exportBackup(source, [], { appVersion: '1.2.0' });
  assert.equal(emptyExport.entryCount, 0, '显式传空模块列表时不应回退导出全部模块');
  assert.deepEqual(Object.keys(emptyExport.modules), []);

  const targetStorage = makeWebStorage();
  const parsed = backup.parseBackup(serialized);
  const res = backup.importBackup(targetStorage, parsed, ['customCss', 'listening']);
  assert.equal(res.restoredKeys, 3);
  assert.deepEqual([...res.restoredModules].sort(), ['customCss', 'listening']);
  assert.equal(targetStorage.getItem('NiceNCM.customCss.v1'), '.am { --accent: #ff6b9d; }');
  assert.equal(targetStorage.getItem('nicencm.listening.v1.42.2026-12'), JSON.stringify({ totalMs: 120000 }));
  assert.equal(targetStorage.getItem('NiceNCM.shortcuts.v1'), null, '未勾选的模块不会被写入');

  assert.throws(() => backup.parseBackup('not json'), /有效的 JSON/);
  assert.throws(() => backup.parseBackup(JSON.stringify({ format: 'other', schemaVersion: 1, modules: {} })), /NiceNCM 备份/);
  assert.throws(() => backup.parseBackup(JSON.stringify({ format: 'nicencm-backup', schemaVersion: 99, modules: {} })), /不支持的备份版本/);
  assert.throws(() => backup.parseBackup(JSON.stringify({
    format: 'nicencm-backup', schemaVersion: 1,
    modules: { customCss: { 'NiceNCM.customCss.v1': 'a'.repeat(70000) } }
  })), /64 KiB/);

  const poisoned = backup.parseBackup(JSON.stringify({
    format: 'nicencm-backup', schemaVersion: 1,
    modules: { settings: { 'MUSIC_U': 'hijack', '__proto__': 'bad', 'NiceNCM.panel.settings': '{"theme":"light"}' } }
  }));
  assert.deepEqual([...Object.keys(poisoned.modules.settings)], ['NiceNCM.panel.settings'], '白名单过滤掉恶意注入键');
});
