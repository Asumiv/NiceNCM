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
function fixture({ song = track, native = () => none, ttml = () => null, remote = () => response(text), timeout } = {}) {
  const ns = { sdk: { songs: { getLyrics: native }, localMusic: { isLocal: s => !!s.localPath } } };
  const calls = [];
  vm.runInNewContext(source, { window: { NiceNCM: ns }, URL, AbortController,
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
