import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { createSdkEnvironment } from './helpers/sdk-environment.mjs';

const song = id => ({
  id, name: "曲目 '" + id, dt: 210000, ar: [{ id: 1, name: '访客' }],
  al: { name: '专辑' }, url: 'https://private.example.test/never-save'
});
const ids = player => Array.from(player.getState().queue, item => Number(item.id));

async function setup(t) {
  const env = createSdkEnvironment();
  const app = env.window.NiceNCM;
  await app.start();
  app._entry = { active: true, storage: { downloadDir: 'D:/Music', cacheDir: 'D:/Cache', capacity: 1024 } };
  const db = new DatabaseSync(':memory:');
  const writes = [];
  const channel = env.window.channel, call = channel.call;
  let fail = false;
  channel.call = (name, cb, args) => {
    if (name !== 'storage.execsql') return call(name, cb, args);
    const [id, sql] = args;
    if (sql.startsWith('INSERT')) {
      writes.push(sql);
      if (fail) {
        fail = false;
        return queueMicrotask(() => env.emit('storage.onexecsqldone', id, 1, []));
      }
    }
    const rows = db.prepare(sql).all();
    queueMicrotask(() => env.emit('storage.onexecsqldone', id, 0, rows));
  };
  t.after(() => db.close());
  async function open(owner) {
    const player = app.sdk.player.createSession();
    const session = app.sdk.persistence.attach(player);
    const close = async () => { session.dispose(); await player.dispose(); };
    t.after(close);
    await session.restore(owner, true);
    return { player, session, close };
  }
  return { open, db, writes, store: app._libraryCache.sessions, failNext() { fail = true; } };
}

test('万首队列只保存一次曲目，进度按小记录写入，重启后继续复用原队列', async t => {
  const { open, writes, store } = await setup(t);
  const { player, session, close } = await open('12');
  player.restoreState({ queue: Array.from({ length: 10000 }, (_, i) => song(i + 1)), songId: '9999', position: 1 });
  await session.flush();
  assert.ok(writes[0].length > 500000);
  assert.doesNotMatch(writes[0], /private\.example/);
  for (let i = 1; i <= 12; ++i) {
    await player.seek(i * 5);
    await session.flush();
  }
  await session.prepareExit();
  assert.equal(writes.length, 13);
  assert.ok(writes.slice(1).every(sql => Buffer.byteLength(sql) < 512 && !sql.includes('曲目')));
  await close();
  const next = await open('12');
  const state = next.player.getState();
  assert.equal(state.queue.length, 10000);
  assert.equal(state.song.name, "曲目 '9999");
  assert.equal(state.playback.status, 'paused');
  assert.equal(state.playback.current, 60);
  await next.player.seek(75.5);
  await next.session.prepareExit();
  assert.equal((await store.read('12')).position, 75.5);
  assert.equal(writes.length, 14);
  assert.ok(writes.at(-1).length < 512);
});

test('保存期间在同一秒内拖动进度后退出，保留最后一次精确位置', async t => {
  const { open, store, writes } = await setup(t);
  const { player, session } = await open('12');
  player.restoreState({ queue: [song(1)], songId: '1', position: 10.1 });
  const initial = session.flush();
  await player.seek(10.9);
  await Promise.all([initial, session.prepareExit()]);
  assert.equal((await store.read('12')).position, 10.9);
  assert.equal(writes.length, 2);
  assert.ok(!writes[1].includes('曲目'));
});

test('队列替换后旧进度失效，保存出错可重试，破损进度不影响基础记录和其他账号', async t => {
  const { open, db, store, failNext } = await setup(t);
  const { player, session } = await open('12');
  player.restoreState({ queue: [song(1), song(2)], songId: '1', position: 5 });
  await session.flush();
  await player.seek(26);
  failNext();
  await assert.rejects(session.flush(), /SQL failed/);
  assert.equal((await store.read('12')).position, 5);
  await session.retry();
  assert.equal((await store.read('12')).position, 26);
  player.restoreState({ queue: [song(3), song(1)], songId: '1', position: 7 });
  failNext();
  await assert.rejects(session.flush(), /SQL failed/);
  assert.equal((await store.read('12')).position, 26);
  await session.retry();
  assert.equal((await store.read('12')).position, 7);
  await player.seek(45);
  await session.flush();
  await session.restore('13', true);
  assert.equal(player.getState().song, null);
  player.restoreState({ queue: [song(1)], songId: '1', position: 3 });
  await session.flush();
  await player.seek(90);
  await session.flush();
  assert.equal((await store.read('12')).position, 45);
  assert.equal((await store.read('13')).position, 90);
  db.exec("UPDATE nicencm_player_session_v1 SET jsonStr='{' WHERE owner='progress:12'");
  const saved = await store.read('12');
  assert.equal(saved.position, 7);
  assert.deepEqual(Array.from(saved.queue, item => item.id), ['3', '1']);
  assert.equal((await store.read('13')).position, 90);
});

test('随机播放、临时拖动及顺序播放跨重启保留，旧版或无效顺序使用现有队列', async t => {
  const { open, db, store } = await setup(t);
  const { player, session, close } = await open('guest');
  player.restoreState({ queue: [1, 2, 3, 4].map(song), songId: '2' });
  player.moveQueue(3, 1);
  const original = ids(player);
  player.setShuffle(true);
  player.moveQueue(0, 2);
  if (String(ids(player)) === String(original)) player.moveQueue(0, 1);
  const shuffled = ids(player);
  player.setRepeatOne(true);
  await session.flush();
  await player.seek(17);
  await session.flush();
  await close();
  const next = await open('guest');
  assert.deepEqual(ids(next.player), shuffled);
  assert.equal(next.player.getState().repeatOne, true);
  assert.equal(next.player.getState().playback.current, 17);
  next.player.setShuffle(false);
  assert.deepEqual(ids(next.player), original);
  assert.equal(next.player.getState().song.id, '2');
  await next.close();
  for (const canonicalOrder of [undefined, [0, 0], [1, 4], [0, '1'], [1]]) {
    const legacy = { version: 1, queue: [song(2), song(1)], songId: '2', shuffle: true, position: 6, canonicalOrder };
    db.prepare("UPDATE nicencm_player_session_v1 SET jsonStr=? WHERE owner='guest'").run(JSON.stringify(legacy));
    const old = await open('guest');
    assert.equal(old.player.getState().playback.current, 6);
    await old.player.seek(15);
    await old.session.flush();
    assert.equal((await store.read('guest')).position, 15);
    old.player.setShuffle(false);
    assert.deepEqual(ids(old.player), [2, 1]);
    await old.close();
  }
});
