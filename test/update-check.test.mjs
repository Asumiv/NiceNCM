import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/sdk/update-check.js', import.meta.url), 'utf8');
const releases = 'https://github.com/Asumiv/NiceNCM/releases';
const releaseUrl = tag => releases + '/tag/' + encodeURIComponent(tag);
const meta = (tag, { source = 'api', ttlSeconds = 1800, ...fields } = {}) =>
  ({ status: 'metadata', source, ttlSeconds, data: JSON.stringify({ tag_name: tag, draft: false,
    prerelease: false, html_url: releaseUrl(tag), body: '修复播放 · 🎵', ...fields }) });
const page = tag => ({ status: 'release', source: 'page', tag, ttlSeconds: 1800 });

function response(payload, ok = true) {
  return { ok, arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(payload)).buffer };
}

function setup(fetch, options = {}) {
  const storage = options.storage ?? new Map();
  const calls = [];
  const events = new Map();
  let now = 1000000;
  const window = {
    NiceNCM: {},
    __NiceNCMToken: Object.hasOwn(options, 'token') ? options.token : 'nicencm-local-test',
    fetch(url, config) {
      const path = url.replace('http://127.0.0.1:9863/nicencm/', '');
      calls.push(path);
      return fetch(path, config, url);
    },
    AbortController, TextDecoder, setTimeout, clearTimeout, setInterval, clearInterval,
    addEventListener(type, fn) { events.set(type, fn); },
    removeEventListener(type, fn) { if (events.get(type) === fn) events.delete(type); },
    localStorage: options.blocked ? null : {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    ...options.globals
  };
  vm.runInNewContext(source, { window, Date: { now: () => now } });
  return { api: window.NiceNCM._updateCheck, storage, calls, events, advance: ms => { now += ms; } };
}

test('primary API: compare SemVer, decode Chinese notes, and do not query Atom', async () => {
  const { api, calls } = setup(async () => response(meta('v0.10.0+win.1')));
  assert.deepEqual(calls, []);
  const newer = await api.check('0.9.9');
  assert.equal(newer.status, 'update');
  assert.equal(newer.tag, 'v0.10.0+win.1');
  assert.equal(newer.releaseUrl, releaseUrl('v0.10.0+win.1'));
  assert.equal(newer.notes, '修复播放 · 🎵');
  assert.equal((await api.check('v0.10.0-rc.1')).status, 'update');
  assert.equal((await api.check('0.10.0+local')).status, 'current');
  assert.equal((await api.check('0.11.0-alpha.1')).status, 'ahead');
  assert.equal((await api.check('0.10.0-01')).status, 'unexpected');
  assert.deepEqual(calls, ['check-update']);
});

test('manual checks coalesce, request loopback without credentials, and reuse persisted results', async () => {
  let finish;
  const a = setup((path, options, url) => {
    assert.equal(path, 'check-update');
    assert.equal(url, 'http://127.0.0.1:9863/nicencm/check-update');
    assert.equal(options.method, 'GET');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(Object.keys(options.headers), ['X-NiceNCM-Token']);
    assert.equal(options.headers['X-NiceNCM-Token'], 'nicencm-local-test');
    assert.equal(options.body, undefined);
    return new Promise(resolve => { finish = resolve; });
  });
  const first = a.api.check('0.4.1');
  const second = a.api.check('0.4.2');
  assert.deepEqual(a.calls, ['check-update']);
  finish(response(meta('v0.4.2', { ttlSeconds: 5 })));
  assert.equal((await first).status, 'update');
  assert.equal((await second).status, 'current');
  const b = setup(async () => response(meta('v0.4.3')), { storage: a.storage });
  assert.equal((await b.api.check('0.4.2')).status, 'current');
  assert.deepEqual(b.calls, []);
  b.advance(5001);
  assert.equal((await b.api.check('0.4.2')).status, 'update');
  assert.deepEqual(b.calls, ['check-update']);
});

test('a new release can be found manually during the previous release cache window', async () => {
  let finish;
  const a = setup((path, options) => {
    assert.equal(options.method, 'GET');
    if (path === 'check-update') return Promise.resolve(response(meta('v0.4.1')));
    assert.equal(path, 'check-update/manual');
    return new Promise(resolve => { finish = resolve; });
  });
  const before = await a.api.check('0.4.1');
  assert.equal(before.status, 'current');
  assert.equal(before.cached, false);
  a.advance(30000);
  const auto = await a.api.check('0.4.1');
  assert.equal(auto.status, 'current');
  assert.equal(auto.cached, true);
  assert.equal(auto.checkedAt, before.checkedAt);
  assert.deepEqual(a.calls, ['check-update']);

  const click = a.api.check('0.4.1', { manual: true });
  const duplicate = a.api.check('0.4.1', { manual: true });
  assert.deepEqual(a.calls, ['check-update', 'check-update/manual']);
  finish(response(meta('v0.5.0')));
  const update = await click;
  assert.equal(update.status, 'update');
  assert.equal(update.tag, 'v0.5.0');
  assert.equal(update.cached, false);
  assert.equal(update.checkedAt, before.checkedAt + 30000);
  assert.equal((await duplicate).tag, update.tag);
});

test('manual checks coalesce even when the scheduled request returns a native cache hit', async () => {
  let completeScheduled;
  const a = setup(async path => path === 'check-update'
    ? new Promise(resolve => { completeScheduled = resolve; })
    : response(meta('v0.5.0')));
  const scheduled = a.api.check('0.4.1');
  const first = a.api.check('0.4.1', { manual: true });
  const second = a.api.check('0.4.1', { manual: true });
  completeScheduled(response({ ...meta('v0.4.1'), cached: true, ageSeconds: 900 }));
  assert.equal((await scheduled).status, 'current');
  assert.equal((await first).tag, 'v0.5.0');
  assert.equal((await second).tag, 'v0.5.0');
  assert.deepEqual(a.calls, ['check-update', 'check-update/manual']);
});

test('native cache reports its original check time; manual does not bypass a cached limit', async () => {
  const a = setup(async (path) => {
    assert.equal(path, 'check-update/manual');
    return response({ ...meta('v0.4.1'), cached: true, ageSeconds: 45 });
  });
  const seen = await a.api.check('0.4.1', { manual: true });
  assert.equal(seen.cached, true);
  assert.equal(seen.checkedAt, 955000);
  a.advance(2000);
  assert.equal((await a.api.check('0.4.1')).checkedAt, seen.checkedAt);

  const b = setup(async () => response({ status: 'limited', source: 'page', ttlSeconds: 120 }));
  assert.equal((await b.api.check('0.4.1')).status, 'limited');
  b.advance(30000);
  const cached = await b.api.check('0.4.1', { manual: true });
  assert.equal(cached.status, 'limited');
  assert.equal(cached.cached, true);
  assert.deepEqual(b.calls, ['check-update']);
});

test('invalid responses, untrusted links, invalid UTF-8 and prereleases never become updates', async () => {
  for (const body of [
    page('v1.0.0-rc.1'), page('https://example.net'), page('../v1.0.0'), page('v01.0.0'), page('v1.0.0\n'),
    meta('v1.0.0', { html_url: 'https://github.com.evil.example/Asumiv/NiceNCM/releases/tag/v1.0.0' }),
    meta('v1.0.0', { html_url: 'https://github.com/Other/NiceNCM/releases/tag/v1.0.0' }),
    meta('v1.0.0', { draft: true }), meta('v1.0.0', { prerelease: true })
  ]) {
    const { api } = setup(async () => response(body));
    const checked = await api.check('0.4.1');
    assert.equal(checked.status, 'unexpected');
    assert.equal(checked.releaseUrl, releases);
  }
  const invalid = setup(async () => ({ ok: true, arrayBuffer: async () => Uint8Array.from([0xC3, 0x28]).buffer }));
  assert.equal((await invalid.api.check('0.4.1')).status, 'unavailable');
  const { api, calls } = setup(async () => response(meta('v9.0.0')), { token: '' });
  assert.equal((await api.check('0.4.1')).status, 'unavailable');
  assert.deepEqual(calls, []);
});

test('fallback: Atom only after a new stable tag and failure is silent, with one notes request', async () => {
  const a = setup(async path => path === 'check-update' ? response(page('v0.4.1')) : assert.fail('Atom should be skipped'));
  assert.equal((await a.api.check('0.4.1')).status, 'current');
  assert.deepEqual(a.calls, ['check-update']);

  const b = setup(async path => path === 'check-update' ? response(page('v0.4.2')) : response({}, false));
  const checks = await Promise.all([b.api.check('0.4.1'), b.api.check('0.4.1')]);
  assert.ok(checks.every(x => x.status === 'update' && x.notes === ''));
  assert.equal((await b.api.check('0.4.1')).status, 'update');
  assert.deepEqual(b.calls, ['check-update', 'update-notes']);

  const c = setup(async path => path === 'check-update'
    ? response(meta('v0.4.2', { source: 'page' }))
    : response({ xml: '<!DOCTYPE foo><feed/>' }));
  assert.equal((await c.api.check('0.4.1')).status, 'update');
  assert.deepEqual(c.calls, ['check-update', 'update-notes']);
});

test('Atom has a five-second client deadline even if a transport ignores cancellation', async () => {
  let expireNotes;
  const a = setup(path => path === 'check-update' ? Promise.resolve(response(page('v0.4.2'))) : new Promise(() => {}), {
    globals: {
      setTimeout(fn, ms) { if (ms === 5000) expireNotes = fn; return ms; },
      clearTimeout() {}
    }
  });
  const check = a.api.check('0.4.1');
  for (let i = 0; i < 20 && !expireNotes; i++) await Promise.resolve();
  assert.ok(expireNotes);
  expireNotes();
  const found = await check;
  assert.equal(found.status, 'update');
  assert.equal(found.notes, '');
});

test('rate limits, missing releases and offline failures are distinct and cool down without storage', async () => {
  let attempt = 0;
  const { api, advance, calls } = setup(async () => {
    if (++attempt === 1) return response({ status: 'limited', source: 'page', ttlSeconds: 120 });
    if (attempt === 2) return response({ status: 'not-found', source: 'api', ttlSeconds: 30 });
    if (attempt === 3) throw new Error('network offline');
    return response(meta('v0.4.1'));
  }, { blocked: true });
  assert.equal((await api.check('0.4.1')).status, 'limited');
  advance(119000);
  assert.equal((await api.check('0.4.1')).status, 'limited');
  assert.equal(calls.length, 1);
  advance(1001);
  assert.equal((await api.check('0.4.1')).status, 'not-found');
  advance(30001);
  assert.equal((await api.check('0.4.1')).status, 'unavailable');
  advance(59999);
  assert.equal((await api.check('0.4.1')).status, 'unavailable');
  advance(2);
  assert.equal((await api.check('0.4.1')).status, 'current');
  assert.equal(calls.length, 4);
});

test('opening a release uses an authenticated loopback POST with only a validated tag', async () => {
  const payloads = [];
  const a = setup(async (path, config) => {
    assert.equal(path, payloads.length === 2 ? 'download-installer' : 'open-release');
    assert.equal(config.method, 'POST');
    assert.equal(config.credentials, 'omit');
    assert.equal(config.headers['X-NiceNCM-Token'], 'nicencm-local-test');
    payloads.push(config.body);
    return response({ ok: true });
  });
  await a.api.openRelease(releases);
  await a.api.openRelease(releaseUrl('v0.4.2+win.1'));
  for (const url of ['https://evil.test', releases + '/tag/../../foo',
      releases + '/tag/v0.4.2?x=1', releases + '/tag/v0.4.2-rc.1']) {
    await assert.rejects(a.api.openRelease(url), /invalid NiceNCM release URL/);
  }
  await assert.rejects(a.api.openRelease(releases, true), /invalid NiceNCM release URL/);
  assert.equal(a.api.installerUrl(releaseUrl('v0.5.1')), releases + '/download/v0.5.1/NiceNCM-v0.5.1-Installer.exe');
  assert.equal(a.api.installerUrl(releaseUrl('v0.5.1+win')), releases + '/download/v0.5.1%2Bwin/NiceNCM-v0.5.1%2Bwin-Installer.exe');
  assert.equal(a.api.installerUrl(releases), null);
  assert.equal(a.api.installerUrl('https://test.invalid'), null);
  await a.api.openRelease(releaseUrl('v0.5.1'), true);
  assert.deepEqual(payloads, ['', 'v0.4.2+win.1', 'v0.5.1']);
  const denied = setup(async () => response({ ok: false }));
  await assert.rejects(denied.api.openRelease(releases), /default browser unavailable/);
});

function scheduled(fetch) {
  const timers = new Map(), seen = [];
  let id = 0;
  const a = setup(fetch, { globals: {
    setTimeout(fn, ms) { timers.set(++id, {fn, ms}); return id; },
    clearTimeout(key) { timers.delete(key); }
  } });
  const run = async delay => {
    assert.equal(timers.size, 1);
    const [[key, { fn, ms }]] = timers;
    assert.equal(ms, delay);
    timers.delete(key);
    a.advance(ms);
    await fn();
  };
  a.api.start('0.4.1', result => seen.push(result.status));
  return { ...a, seen, timers, run };
}

test('launch and half-hour checks share one timer and request, cleaned up on pagehide', async () => {
  const a = scheduled(async () => response(meta('v0.4.1')));
  a.api.start('0.4.0', result => a.seen.push(result.status));
  await a.run(0);
  await a.run(1800000);
  assert.deepEqual(a.calls, ['check-update', 'check-update']);
  assert.deepEqual(a.seen, ['current', 'update', 'current', 'update']);
  a.events.get('pagehide')();
  assert.equal(a.timers.size, 0);
});

test('offline checks bypass error caches for three retries then resume the normal schedule', async () => {
  const a = scheduled(async () => { throw new Error('offline'); });
  for (const delay of [0, 15000, 60000, 300000, 1800000]) await a.run(delay);
  assert.equal(a.calls.length, 5);
  assert.deepEqual(a.seen, Array(5).fill('unavailable'));
  await a.run(15000);
  assert.equal(a.calls.length, 6);
});

test('manual recovery bypasses errors immediately and cancels the pending retry', async () => {
  let offline = true;
  const a = scheduled(async () => {
    if (offline) throw new Error('offline');
    return response(meta('v0.5.0'));
  });
  await a.run(0);
  offline = false;
  const fresh = await a.api.check('0.4.1', { manual:true });
  assert.equal(fresh.status, 'update');
  assert.equal(fresh.cached, false);
  assert.deepEqual(a.calls, ['check-update', 'check-update/manual']);
  await a.run(1800000);
  assert.equal(a.calls.length, 3);
});

test('automatic checks wait for the remaining provider backoff even after a manual click', async () => {
  const a = scheduled(async () => response({status:'limited', source:'page', ttlSeconds:900}));
  await a.run(0);
  a.advance(10000);
  const cached = await a.api.check('0.4.1', {manual:true});
  assert.equal(cached.cached, true);
  assert.equal(a.calls.length, 1);
  await a.run(890000);
  assert.equal(a.calls.length, 2);
});
test('a new client launch refreshes unexpired metadata but respects rate limits', async () => {
  const storage = new Map();
  const client = (id, payload) => setup(async () => response(payload),
    { storage, globals: { __NiceNCMLaunch: id } });
  await client('first', meta('v0.5.0')).api.check('0.5.0');
  const same = client('first', null);
  assert.equal((await same.api.check('0.5.0')).cached, true);
  assert.deepEqual(same.calls, []);
  const restart = client('second', meta('v0.5.1'));
  assert.equal((await restart.api.check('0.5.0')).status, 'update');
  assert.deepEqual(restart.calls, ['check-update']);
  await client('third', { status: 'limited', source: 'page', ttlSeconds: 900 }).api.check('0.5.0');
  const limited = client('fourth', null);
  assert.equal((await limited.api.check('0.5.0')).status, 'limited');
  assert.deepEqual(limited.calls, []);
});


test('in-client installUpdate and installStatus validate tag and poll loopback endpoints', async () => {
  const seen = [];
  const { api } = setup(async (path, options) => {
    seen.push({ path, method: options.method, body: options.body, token: options.headers['X-NiceNCM-Token'] });
    if (path === 'install-update') return response({ state: 'downloading', tag: options.body, source: 'mirror', received: 0, total: 726016 });
    if (path === 'install-status') return response({ state: 'launched', tag: 'v0.15.3', source: 'mirror', path: 'C:\\Users\\Test\\Downloads\\NiceNCM-v0.15.3-Installer.exe' });
    throw new Error('unexpected path ' + path);
  });
  const started = await api.installUpdate(releaseUrl('v0.15.3'));
  assert.equal(started.state, 'downloading');
  assert.equal(started.source, 'mirror');
  const polled = await api.installStatus();
  assert.equal(polled.state, 'launched');
  assert.deepEqual(seen, [
    { path: 'install-update', method: 'POST', body: 'v0.15.3', token: 'nicencm-local-test' },
    { path: 'install-status', method: 'GET', body: undefined, token: 'nicencm-local-test' }
  ]);
  await assert.rejects(() => api.installUpdate(releases), /invalid NiceNCM release URL/);
  await assert.rejects(() => api.installUpdate('https://evil.test/v0.15.3'), /invalid NiceNCM release URL/);
});
