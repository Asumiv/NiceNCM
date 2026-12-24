import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/sdk/lyrics.js', import.meta.url), 'utf8');
const none = { lines: [], synced: false };
const track = { id: 1001, name: 'Test Lantern', ar: [{ name: 'Fixture Maker' }], dt: 125000, al: { name: 'Test Album' } };
const text = { trackName: track.name, artistName: 'Fixture Maker', albumName: 'Test Album', duration: 125,
  syncedLyrics: '[00:01.50]Fixture one\n[00:03.25]Fixture two', plainLyrics: 'Fixture plain' };
const response = (record, status = 200, headers = {}) => new Response(JSON.stringify(record), {
  status, headers: { 'Content-Type': 'application/json', ...headers } });
function fixture({ song = track, native = () => none, ttml = () => null, remote = () => response(text), timeout, token } = {}) {
  const ns = { sdk: { songs: { getLyrics: native }, localMusic: { isLocal: s => !!s.localPath } } };
  const calls = [];
  const win = { NiceNCM: ns };
  if (token) win.__NiceNCMToken = token;
  vm.runInNewContext(source, { window: win, URL, AbortController,
    fetch: (...args) => { calls.push(args); return remote(...args); }, setTimeout: timeout || setTimeout, clearTimeout });
  ns._ttml = { fetch: async (...args) => ttml(...args) };
  let current = { song }, listener;
  const s = ns._lyricSession.createSession({ getState: () => current, subscribe(fn) { listener = fn; return () => {}; } });
  const ready = () => new Promise((resolve, reject) => {
    const deadline = setTimeout(() => { detach(); reject(Error('state change timed out')); }, 900);
    let detach = () => {};
    detach = s.subscribe(v => {
      if (!['ready', 'error'].includes(v.status)) return;
      clearTimeout(deadline); queueMicrotask(() => detach()); resolve(v);
    });
  });
  return { ns, s, calls, ready, open() { s.setVisible(true); return ready(); },
    setSong(song) { listener(current = { song }); } };
}

test('automatic, visible pane only, and existing native/local/TTML priority', async () => {
  const f = fixture();
  f.setSong({ ...track, id: 9001 }); await Promise.resolve();
  assert.equal(f.calls.length, 0);
  assert.equal(f.s.setExternalEnabled, undefined);
  const settings = JSON.parse(readFileSync(new URL('../themes/Spotify/settings.json', import.meta.url), 'utf8'));
  assert.ok(!Object.hasOwn(settings, 'externalLyrics'));
  assert.equal((await f.open()).source, 'LRCLIB');
  assert.equal(f.calls.length, 1);
  const originals = [track, { ...track, localPath: 'C:\\sample\\fixture.flac' }];
  for (const song of originals) {
    const g = fixture({ song, native: () => ({ lines: [{ time: 1, text: 'Original fixture' }], synced: true }) });
    assert.equal((await g.open()).lines[0].text, 'Original fixture'); assert.equal(g.calls.length, 0); g.s.dispose();
  }
  const t = fixture({ ttml: () => [{ startTime: 100, endTime: 300, words: [{ word: 'TTML fixture', startTime: 100, endTime: 300 }] }] });
  assert.equal((await t.open()).source, 'AMLL TTML DB'); assert.equal(t.calls.length, 0); t.s.dispose();
  const i = fixture({ native: () => ({ ...none, instrumental: true }) });
  assert.equal((await i.open()).instrumental, true); assert.equal(i.calls.length, 0); i.s.dispose(); f.s.dispose();
});

test('external synced lyrics match a local song by metadata and never leak file path/id; cache is reused', async () => {
  const f = fixture({ song: { ...track, id: 'local:private', localPath: 'C:\\secret\\sample.flac' } });
  const v = await f.open(), [url, opts] = f.calls[0];
  assert.equal(v.source, 'LRCLIB'); assert.equal(v.synced, true); assert.equal(v.lines[1].time, 3.25);
  assert.equal(v.timedLines[0].startTime, 1500);
  assert.deepEqual(Object.fromEntries(new URL(url).searchParams), { track_name: track.name, artist_name: 'Fixture Maker', duration: '125', album_name: 'Test Album' });
  assert.equal(new URL(url).origin, 'https://lrclib.net'); assert.equal(opts.credentials, 'omit'); assert.equal(opts.referrerPolicy, 'no-referrer');
  assert.match(opts.headers['Lrclib-Client'], /NiceNCM/); assert.ok(!url.includes('secret'));
  f.s.setVisible(false); f.s.setVisible(true); await f.ready(); assert.equal(f.calls.length, 1);
  f.s.dispose();
});

test('plain lyrics have no fabricated timestamps; explicit instrumental stays empty', async () => {
  const f = fixture({ remote: () => response({ ...text, syncedLyrics: 'invalid', plainLyrics: 'Plain A\nPlain B' }) });
  const v = await f.open();
  assert.equal(v.synced, false); assert.equal(v.lines[1].text, 'Plain B'); assert.equal(v.lines[1].time, null); assert.equal(v.timedLines.length, 0); f.s.dispose();
  const i = fixture({ remote: () => response({ ...text, instrumental: true }) });
  const instrumental = await i.open(); assert.equal(instrumental.instrumental, true); assert.equal(instrumental.lines.length, 0); i.s.dispose();
});

test('ignore wrong versions, artists, durations and albums; do not query placeholders or paths', async () => {
  for (const patch of [{ trackName: 'Test Lantern (Live)' }, { artistName: 'Other' }, { duration: 128 }, { albumName: 'Live' }]) {
    const f = fixture({ remote: () => response({ ...text, ...patch }) }); assert.equal((await f.open()).lines.length, 0); f.s.dispose();
  }
  for (const patch of [{ ar: [{ name: '本地音乐' }] }, { name: 'C:\\private\\sample.flac' }, { dt: 0 }]) {
    const f = fixture({ song: { ...track, ...patch } }); assert.equal((await f.open()).lines.length, 0); assert.equal(f.calls.length, 0); f.s.dispose();
  }
});

test('404 gets a short negative cache; native read failure does not contact LRCLIB', async () => {
  const f = fixture({ remote: () => response({}, 404) });
  assert.equal((await f.open()).status, 'ready'); f.s.setVisible(false); f.s.setVisible(true); await f.ready(); assert.equal(f.calls.length, 1); f.s.dispose();
  const g = fixture({ native: () => { throw Error('fixture'); } });
  assert.equal((await g.open()).status, 'error'); assert.equal(g.calls.length, 0); g.s.dispose();
});

test('headers, credits and bare timestamps alone do not block automatic lookup', async () => {
  const f = fixture({ native: () => f.ns._lyrics.parse({ lrc: { lyric:
    '[ar:Fixture Maker]\n[by:Test]\n[00:00.0]\n{"t":0,"c":[{"tx":"Fixture credit"}]}' } }) });
  assert.equal((await f.open()).source, 'LRCLIB'); assert.equal(f.calls.length, 1); f.s.dispose();
});

test('manual retry after transient errors, 429 backoff, and aborted timeout', async () => {
  let count = 0;
  const f = fixture({ remote: () => ++count === 1 ? response({}, 500) : response(text) });
  assert.equal((await f.open()).status, 'error'); await f.s.retry(); assert.equal(f.s.getState().source, 'LRCLIB'); f.s.dispose();
  const r = fixture({ remote: () => response({}, 429, { 'Retry-After': '60' }) });
  assert.equal((await r.open()).status, 'error'); await r.s.retry(); assert.equal(r.calls.length, 1); r.s.dispose();
  const t = fixture({ timeout: fn => setTimeout(fn, 5), remote: (_, opts) => new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(Error('timeout')))) });
  assert.equal((await t.open()).status, 'error'); assert.equal(t.calls[0][1].signal.aborted, true); t.s.dispose();
});

test('late response from previous track cannot overwrite the current lyric document', async () => {
  let arrived, finish; const started = new Promise(resolve => { arrived = resolve; });
  const other = { ...track, id: 2002, name: 'Next fixture' };
  const f = fixture({ remote: url => new URL(url).searchParams.get('track_name') === other.name
    ? response({ ...text, trackName: other.name, plainLyrics: 'Second fixture', syncedLyrics: null })
    : new Promise(resolve => { finish = resolve; arrived(); }) });
  f.s.setVisible(true); await started; f.setSong(other);
  assert.equal((await f.ready()).lines[0].text, 'Second fixture'); assert.equal(f.calls[0][1].signal.aborted, true);
  finish(response(text)); await new Promise(r => setImmediate(r)); assert.equal(f.s.getState().lines[0].text, 'Second fixture'); f.s.dispose();
});

test('original component receives matched LRC or plain lyrics and preserves native responses', async () => {
  for (const mode of ['synced', 'plain', 'offline']) {
    const seen = [], callbacks = new Map();
    const ns = { sdk: { songs: { get(id) { seen.push(id); return { ...track, id }; } } } };
    const channel = { call(name, callback, [req]) {
      if (name === 'network.aegisEncrypt') callback({ encryptedBody: req.token });
      else callbacks.set(req.body, callback);
    } };
    const root = { NiceNCM: ns, channel, addEventListener() {} };
    vm.runInNewContext(source, { window: root, URL, URLSearchParams, atob, AbortController, setTimeout, clearTimeout,
      fetch: async () => {
        if (mode === 'offline') throw Error('offline');
        return response(mode === 'plain' ? { ...text, syncedLyrics: null } : text);
      } });
    ns._observeOriginalLyrics();
    function request(id) {
      const token = 'request-' + id;
      channel.call('network.aegisEncrypt', () => {}, [{ token, body: JSON.stringify({ body: btoa('id=' + id + '&lv=-1') }) }]);
      return new Promise(resolve => channel.call('network.fetch', resolve, [{
        body: token, url: 'https://interfacepc.music.163.com/xeapi/song/lyric/v1'
      }]));
    }
    const missing = request(1001), existing = request(1002), instrumental = request(1003);
    const result = body => ({ status: 200, code: 0, blob: JSON.stringify({ code: 200, ...body }) });
    const original = result({ lrc: { lyric: 'Native' }, uncollected: true });
    const pure = result({ nolyric: true });
    const empty = result({ uncollected: true });
    callbacks.get('request-1002')(original);
    callbacks.get('request-1001')(empty);
    callbacks.get('request-1003')(pure);
    assert.equal(await existing, original);
    assert.equal(await instrumental, pure);
    const value = await missing;
    assert.deepEqual(seen, ['1001']);
    if (mode === 'offline') { assert.equal(value, empty); continue; }
    const body = JSON.parse(value.blob);
    assert.equal(body.uncollected, false);
    assert.match(body.lrc.lyric, /LRCLIB$/);
    assert.ok(body.lrc.lyric.startsWith(mode === 'plain' ? 'Fixture plain' : '[00:01.500]Fixture one'));
  }
});

test('cloud fallback uses native parser and Redux effects only for confirmed empty cloud lyrics', async () => {
  const { ns, calls } = fixture();
  const state = {
    playing: { onlineResourceId: '1001', resourceIsCloudSong: true, curPlaying: { track } },
    'page:vinylPage': { pageState: 'opened' },
    'async:lyric': { resourceTrackId: '1001', isCloudLyric: true, displayType: 'pure', lyricLines: [] }
  };
  const empty = state['async:lyric'];
  const actions = [];
  let sync;
  const store = { getState: () => state, subscribe(fn) { sync = fn; }, dispatch(action) {
    actions.push(action);
    if (action.type === 'async:lyric/updateLyric') {
      state['async:lyric'] = { ...empty, ...action.payload.lyric };
      sync();
    }
  } };
  const root = { __reactContainerTest: { stateNode: { current: { memoizedProps: { store } } } } };
  const webpackJsonp = [];
  webpackJsonp.push = ([, modules, [[key]]]) => modules[key]({}, {}, {
    m: { 19: 'currentUsedLyric tailArtistInfos' },
    c: { 19: { exports: { a(raw) {
      const parsed = ns._lyrics.parse(raw);
      return { displayType: 'default', scrollable: parsed.synced,
        lyricLines: parsed.lines.map(line => ({ time: line.time, lyric: line.text })) };
    } } } }
  });
  const window = { NiceNCM: ns, document: { getElementById: () => root }, webpackJsonp,
    setTimeout, addEventListener() {} };
  vm.runInNewContext(readFileSync(new URL('../src/sdk/cloud-lyrics.js', import.meta.url), 'utf8'),
    { window, AbortController });
  const settle = () => new Promise(resolve => setImmediate(resolve));
  state['async:lyric'] = { ...empty, lyricLines: [{ lyric: 'original' }] };
  ns._observeCloudLyrics();
  await settle();
  for (const fields of [{ isLoading: true }, { isLyricFetchFailed: true }, { resourceTrackId: 'old' }, { isCloudLyric: false }]) {
    state['async:lyric'] = { ...empty, ...fields };
    sync();
    await settle();
  }
  assert.equal(calls.length, 0);
  state['async:lyric'] = empty;
  sync();
  await settle();
  assert.equal(calls.length, 1);
  assert.deepEqual(actions.map(a => a.type), ['async:lyric/updateLyric', 'async:lyric/setNativeLyric']);
  assert.equal(actions[0].payload.lyric.lyricLines[0].lyric, 'Fixture one');
  assert.equal(actions[1].payload.formattedLyric, actions[0].payload.lyric);
  assert.match(actions[1].payload.lyric.lrc.lyric, /LRCLIB$/);
  let finish;
  ns._cloudLyrics = () => new Promise(resolve => { finish = resolve; });
  state['async:lyric'] = empty;
  sync();
  await settle();
  state.playing.onlineResourceId = '1002';
  sync();
  finish({ lines: [{ text: 'stale' }] });
  await settle();
  assert.equal(actions.length, 2);
});

test('LRCLIB Traditional Chinese lyrics and metadata simplify via loopback, skip Japanese, and degrade cleanly', async () => {
  const map = new Map([['愛', '爱'], ['與', '与'], ['夢', '梦'], ['倫', '伦'], ['葉', '叶'], ['說', '说'], ['歌', '歌'], ['詞', '词']]);
  const toSimp = value => Array.from(value, ch => map.get(ch) || ch).join('');
  const zhSong = { id: 3001, name: '说好不哭', ar: [{ name: '周杰伦' }], dt: 222000, al: { name: '叶惠美' } };
  const zhRecord = {
    trackName: '說好不哭', artistName: '周杰倫', albumName: '葉惠美', duration: 222,
    syncedLyrics: '[00:01.50]愛與夢想\n[00:03.25]歌詞測試', plainLyrics: '愛與夢想'
  };
  const routed = (record, { failSimplify = false } = {}) => (url, opts) => {
    if (String(url) === 'http://127.0.0.1:9863/nicencm/simplify-chinese') {
      assert.equal(opts.method, 'POST');
      assert.equal(opts.headers['X-NiceNCM-Token'], 'tok-test');
      if (failSimplify) return response({ ok: false }, 500);
      return response({ ok: true, text: toSimp(opts.body) });
    }
    return response(record);
  };

  // Synced Traditional Chinese lyrics + Traditional/Simplified metadata equivalence + cache reuse
  const f = fixture({ song: zhSong, token: 'tok-test', remote: routed(zhRecord) });
  const v = await f.open();
  assert.equal(v.source, 'LRCLIB');
  assert.equal(v.synced, true);
  assert.equal(v.lines[0].text, '爱与梦想');
  assert.equal(v.lines[1].text, '歌词測試');
  assert.equal(v.timedLines[0].words[0].word, '爱与梦想');
  const firstCalls = f.calls.length;
  f.s.setVisible(false); f.s.setVisible(true); await f.ready();
  assert.equal(f.calls.length, firstCalls);
  f.s.dispose();

  // Plain Traditional Chinese lyrics simplify; mismatched versions still rejected
  const plain = fixture({ song: zhSong, token: 'tok-test', remote: routed({ ...zhRecord, syncedLyrics: null, plainLyrics: '愛與夢\n說好' }) });
  const pv = await plain.open();
  assert.equal(pv.synced, false);
  assert.deepEqual(Array.from(pv.lines, l => l.text), ['爱与梦', '说好']);
  plain.s.dispose();
  const wrong = fixture({ song: zhSong, token: 'tok-test', remote: routed({ ...zhRecord, trackName: '說好不哭 (Live)' }) });
  assert.equal((await wrong.open()).lines.length, 0);
  wrong.s.dispose();

  // Japanese lyrics with kana are kept as-is without contacting the Chinese simplifier
  const jpSong = { id: 3002, name: '愛してる', ar: [{ name: '歌手' }], dt: 200000, al: { name: 'Album' } };
  const jpRecord = {
    trackName: '愛してる', artistName: '歌手', albumName: 'Album', duration: 200,
    syncedLyrics: '[00:01.00]愛しているよ\n[00:03.00]夢の中で永遠に'
  };
  const jp = fixture({ song: jpSong, token: 'tok-test', remote: routed(jpRecord) });
  const jv = await jp.open();
  assert.equal(jv.lines[0].text, '愛しているよ');
  assert.equal(jp.calls.length, 1);
  jp.s.dispose();

  // Failure or missing loopback token gracefully falls back to original Traditional lyrics
  const exactZhSong = { ...zhSong, name: '說好不哭', ar: [{ name: '周杰倫' }], al: { name: '葉惠美' } };
  const degraded = fixture({ song: exactZhSong, token: 'tok-test', remote: routed(zhRecord, { failSimplify: true }) });
  assert.equal((await degraded.open()).lines[0].text, '愛與夢想');
  degraded.s.dispose();
  const noToken = fixture({ song: exactZhSong, remote: routed(zhRecord) });
  assert.equal((await noToken.open()).lines[0].text, '愛與夢想');
  assert.equal(noToken.calls.length, 1);
  noToken.s.dispose();
});
