import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { createMemoryStorage } from './helpers/sdk-environment.mjs';

const song = (id, artist = id) => ({ id, name: '曲目 ' + id, ar: [{ id: artist, name: '歌手 ' + artist }] });
const pool = Array.from({ length: 90 }, (_, i) => song(100 + i));
const ids = page => Array.from(page.items, s => s.id);

function fixture() {
  let now = new Date(2026, 0, 1, 23, 55), userId = 42, calls = 0;
  const cache = new Map(), storage = createMemoryStorage();
  const ns = {}, window = { NiceNCM: ns, localStorage: storage, setTimeout, clearTimeout };
  const context = vm.createContext({ window, AbortController, Date: class extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return +now; }
  } });
  for (const name of ['listening', 'daily-plus', 'library']) {
    vm.runInContext(readFileSync(new URL('../src/sdk/' + name + '.js', import.meta.url), 'utf8'), context);
  }
  const sdk = {
    account: { getCurrent: async () => ({ userId }) },
    songs: { getLikedIds: async () => [], getMany: async () => [] },
    artists: { getSimilar: async () => [], getSongs: async () => ({ items: [] }) },
    recommendations: {
      getDailySongs: async () => { calls++; return pool.slice(0, 30); },
      getPrivateRadar: async () => ({ tracks: pool.slice(30) }),
      getRecommendedPlaylists: async () => []
    },
    librarySnapshots: {
      lastAccount: async () => null, rememberAccount: async () => {},
      save: async (owner, key, value) => cache.set(owner + ':' + key, structuredClone(value)),
      read: async (owner, key) => cache.get(owner + ':' + key)
    }
  };
  const open = () => ns._createLibrarySession(sdk, { subscribe: () => () => {} }, () => {}, () => {}, assert.fail);
  const listen = (age, id, artist, ms) => {
    const date = new Date(now);
    date.setDate(date.getDate() - age);
    storage.setItem('nicencm.listening.v1.42.' + ns._listening.dayKey(date), JSON.stringify([
      { id: String(id), name: '曲目 ' + id, artists: ['歌手 ' + artist], aids: [String(artist)], ms }
    ]));
  };
  return { sdk, open, window, listen, cache, calls: () => calls, switchTo: id => { userId = id; },
    tomorrow: () => { now = new Date(+now + 600000); } };
}

test('每日拾音按账号和本地日期复用快照，换批与隔日避开上一批，不改动原日推', async () => {
  const f = fixture(), library = f.open();
  await Promise.all([library.load('dailyPlus'), library.load('dailyPlus')]);
  const first = library.getState().dailyPlus;
  assert.equal(first.meta.day, '2026-01-01');
  assert.equal(first.items.length, 30);
  assert.equal(new Set(ids(first)).size, 30);
  assert.equal(library.findSong(first.items[0].id), first.items[0]);
  assert.equal(library.getState().daily.loaded, false);
  const reopened = f.open();
  await reopened.load('dailyPlus');
  assert.deepEqual(ids(reopened.getState().dailyPlus), ids(first));
  assert.equal(f.calls(), 1);
  await reopened.load('dailyPlus');
  const second = reopened.getState().dailyPlus;
  assert.equal(second.meta.batch, 1);
  assert.ok(ids(second).every(id => !ids(first).includes(id)));
  f.tomorrow();
  await reopened.load('dailyPlus');
  const third = reopened.getState().dailyPlus;
  assert.equal(third.meta.day, '2026-01-02');
  assert.equal(third.meta.batch, 0);
  assert.ok(ids(third).every(id => !ids(second).includes(id)));
  f.switchTo(43);
  const other = f.open();
  await other.load('dailyPlus');
  assert.equal(f.calls(), 4);
  assert.ok(f.cache.has('43:dailyPlus'));
  await other.load('daily');
  assert.deepEqual(ids(other.getState().daily), pool.slice(0, 30).map(s => s.id));
});

test('每日拾音跨年读取 28 天，跳过短听偏好、降低近期重复、召回相似歌手并打散', async () => {
  const f = fixture(), lib = f.open();
  f.listen(1, 12, 7, 500000);
  f.listen(0, 13, 9, 5000);
  f.listen(28, 15, 11, 900000);
  const queries = [];
  f.sdk.artists.getSimilar = async id => { queries.push(id); return [{ id: 80 }]; };
  f.sdk.artists.getSongs = async id => ({ items: String(id) === '7' ? [song(11,7), song(12,7), song(14,7)] : [song(20,80)] });
  f.sdk.recommendations.getDailySongs = async () => [song(13,9), song(15,11), song(16,16), song(17,17)];
  f.sdk.recommendations.getPrivateRadar = async () => null;
  await lib.load('dailyPlus');
  const page = lib.getState().dailyPlus;
  assert.deepEqual(queries, ['7']);
  assert.equal(page.meta.reasons[20], '与 歌手 7 相似');
  assert.equal(page.meta.reasons[11], '近期听过的歌手');
  assert.equal(page.meta.reasons[13], '每日精选');
  assert.equal(page.meta.reasons[15], '每日精选');
  assert.ok([11,14].includes(ids(page)[0]));
  assert.ok(![11,12,14].includes(ids(page)[1]));
  assert.ok(ids(page).indexOf(12) > ids(page).indexOf(14));
});

test('每日拾音红心取样有限，过滤无效歌曲和重复版本，单一来源失败仍可播放', async () => {
  const f = fixture(), lib = f.open();
  let sampled;
  f.sdk.songs.getLikedIds = async () => Array.from({ length: 200 }, (_, i) => i+1);
  f.sdk.songs.getMany = async values => { sampled = values.length; return [song(1,8)]; };
  f.sdk.recommendations.getDailySongs = async () => { throw new Error('offline'); };
  f.sdk.recommendations.getPrivateRadar = async () => ({ tracks: [
    song(201,8), song(201,8), { ...song(202,8), name: ' 曲目 201 ' },
    song(203), song(1,8), song('local:1'), null, { id: 17 }, { ...song(204), privilege: { st: -200 } }
  ] });
  await lib.load('dailyPlus');
  const page = lib.getState().dailyPlus;
  assert.equal(sampled, 60);
  assert.equal(page.items.length, 3);
  assert.equal(page.meta.reasons[ids(page)[0]], '红心歌手');
  assert.equal(ids(page).at(-1), 1);
  f.sdk.recommendations.getPrivateRadar = async () => null;
  await lib.load('dailyPlus');
  assert.ok(lib.getState().dailyPlus.error);
  assert.deepEqual(ids(lib.getState().dailyPlus), ids(page));
});

test('每日拾音慢来源超时后使用已返回的歌，取消时不保存结果', async () => {
  const f = fixture(), lib = f.open();
  f.window.setTimeout = fn => setTimeout(fn, 10);
  f.sdk.recommendations.getPrivateRadar = () => new Promise(() => {});
  await lib.load('dailyPlus');
  assert.equal(lib.getState().dailyPlus.items.length, 30);
  const before = f.cache.get('42:dailyPlus');
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  f.sdk.recommendations.getDailySongs = async () => { started(); return pool; };
  const pending = lib.load('dailyPlus');
  await ready;
  lib.cancel('dailyPlus');
  await pending;
  assert.equal(f.cache.get('42:dailyPlus'), before);
  assert.equal(lib.getState().dailyPlus.loading, false);
});
