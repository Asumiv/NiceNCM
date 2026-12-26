import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/sdk/now-playing-transport.js', import.meta.url), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const ok = () => Promise.resolve({ ok: true, json: async () => ({ ok: true }) });

function transport(fetch) {
  const timers = new Map();
  const window = {
    NiceNCM: {}, fetch,
    setTimeout(fn, delay) { timers.set(fn, delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  };
  vm.runInNewContext(source, { window, TextEncoder });
  return {
    configure: (enabled = true) => window.NiceNCM.configureNowPlayingService(enabled, false, 9863),
    publish: (id, lyric) => window.NiceNCM.publishNowPlaying('{}', '{}', JSON.stringify({ id }), null, lyric),
    state: window.NiceNCM._nowPlayingTransport.getState,
    timers,
    async fire(ms) {
      const entry = [...timers].find(([, delay]) => delay === ms);
      assert.ok(entry, 'expected timer ' + ms);
      timers.delete(entry[0]);
      entry[0]();
      await tick();
    }
  };
}

test('NowPlaying keeps ordinary lyrics when UTF-8 karaoke exceeds the native limit', async () => {
  const sent = [];
  const t = transport((url, options) => {
    if (url.endsWith('/publish')) sent.push(options.body);
    return ok();
  });
  t.configure();
  await tick();
  const lyric = JSON.stringify({ lrc: 'line', karaokeLyric: '音'.repeat(180000), hasKaraokeLyric: true });
  for (let i = 0; i < 2; ++i) {
    t.publish('A', lyric);
    await t.fire(20);
    assert.ok(Buffer.byteLength(sent[i]) <= 512 * 1024);
    const data = JSON.parse(JSON.parse(sent[i]).lyric);
    assert.equal(data.lrc, 'line');
    assert.equal(data.hasKaraokeLyric, false);
  }
  t.publish('B', JSON.stringify({ lrc: 'x'.repeat(550000) }));
  await t.fire(20);
  assert.equal(JSON.parse(sent[2]).lyric, '{}');
  assert.equal(t.timers.size, 0);
});

test('NowPlaying HTTP 413 falls back once without reconnecting or blocking new tracks', async () => {
  const sent = [];
  const t = transport((url, options) => {
    if (!url.endsWith('/publish')) return ok();
    sent.push(JSON.parse(options.body));
    return sent.length <= 2 ? Promise.resolve({ ok: false, status: 413 }) : ok();
  });
  t.configure();
  await tick();
  t.publish('A', '{"lrc":"test"}');
  await t.fire(20);
  await t.fire(20);
  assert.equal(sent[1].lyric, '{}');
  assert.equal(t.timers.size, 0);
  assert.match(t.state().lastError, /413/);
  t.publish('B', '{"lrc":"new"}');
  await t.fire(20);
  assert.equal(JSON.parse(sent[2].track).id, 'B');
  assert.equal(t.state().lastError, null);
});

test('NowPlaying retries failed configuration with capped backoff and flushes on recovery', async () => {
  let attempts = 0;
  const t = transport(() => ++attempts <= 5 ? Promise.reject(Error('offline')) : ok());
  t.configure();
  t.publish('A');
  await tick();
  for (const ms of [5000, 10000, 20000, 30000, 30000]) await t.fire(ms);
  assert.equal(t.state().available, true);
  await t.fire(20);
  assert.equal(attempts, 7);
  assert.equal(t.timers.size, 0);
});

for (const newer of [false, true]) {
  test('NowPlaying replays ' + (newer ? 'the newest queued snapshot' : 'a failed snapshot while paused'), async () => {
    const ids = [];
    let fail;
    const t = transport((url, options) => {
      if (url.endsWith('/configure')) return ok();
      ids.push(JSON.parse(JSON.parse(options.body).track).id);
      return ids.length === 1 ? new Promise((_, reject) => { fail = reject; }) : ok();
    });
    t.configure();
    await tick();
    t.publish('A');
    await t.fire(20);
    if (newer) { t.publish('B'); t.publish('C'); await t.fire(20); }
    fail(Error('offline'));
    await tick();
    await t.fire(5000);
    await t.fire(20);
    assert.deepEqual(ids, ['A', newer ? 'C' : 'A']);
    assert.equal(t.timers.size, 0);
  });
}

test('NowPlaying ignores late publish results after disabling the service', async () => {
  let finish;
  const t = transport(url => url.endsWith('/configure') ? ok() : new Promise(resolve => { finish = resolve; }));
  t.configure();
  await tick();
  t.publish('A');
  await t.fire(20);
  t.configure(false);
  await tick();
  finish(ok());
  await tick();
  assert.equal(t.state().available, false);
  assert.equal(t.timers.size, 0);
});
