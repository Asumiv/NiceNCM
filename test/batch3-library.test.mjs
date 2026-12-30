import assert from 'node:assert/strict';
import test from 'node:test';
import { createSdkEnvironment } from './helpers/sdk-environment.mjs';

test('第三批曲库与发现能力：云端关注歌手/收藏专辑、官方榜单、漫游模式、歌单编辑/批量与网盘删除', async () => {
  const calls = [];
  const ownPlaylist = {
    id: 5001, name: '旧歌单名', description: '旧简介', specialType: 0, subscribed: false,
    creator: { userId: 777, nickname: '测试用户' }, trackCount: 2,
    trackIds: [{ id: 1001 }, { id: 1002 }],
    tracks: [
      { id: 1001, name: '歌一', dt: 180000, ar: [{ id: 1, name: '歌手甲' }], al: { id: 10, name: '专一' } },
      { id: 1002, name: '歌二', dt: 200000, ar: [{ id: 2, name: '歌手乙' }], al: { id: 11, name: '专二' } }
    ]
  };
  const likedPlaylist = {
    id: 5000, name: '我喜欢的音乐', specialType: 5, subscribed: false,
    creator: { userId: 777, nickname: '测试用户' }, trackCount: 1, trackIds: [{ id: 1001 }]
  };
  const foreignPlaylist = {
    id: 6001, name: '他人歌单', specialType: 0, subscribed: true,
    creator: { userId: 999, nickname: '别人' }, trackCount: 1, trackIds: [{ id: 1001 }]
  };
  let cloudSongs = [
    { songId: 7001, songName: '云盘曲一', artist: '云歌手', album: '云专辑', fileName: 'a.flac', fileSize: 30000000, bitrate: 999000, addTime: 1700000000000, simpleSong: { id: 7001, name: '云盘曲一', dt: 210000, ar: [{ id: 1, name: '云歌手' }], al: { id: 10, name: '云专辑' } } },
    { songId: 7002, songName: '云盘曲二', artist: '云歌手', album: '云专辑', fileName: 'b.mp3', fileSize: 8000000, bitrate: 320000, addTime: 1700000001000, simpleSong: { id: 7002, name: '云盘曲二', dt: 190000, ar: [{ id: 1, name: '云歌手' }], al: { id: 10, name: '云专辑' } } }
  ];

  const env = createSdkEnvironment({
    api: (path, data) => {
      calls.push({ path, data });
      if (path === '/api/w/nuser/account/get') {
        return { code: 200, account: { id: 777 }, profile: { userId: 777, nickname: '测试用户' } };
      }
      if (path === '/api/artist/sublist') {
        const offset = Number(data.offset) || 0;
        if (offset === 0) {
          return { code: 200, count: 2, hasMore: true, data: [{ id: 301, name: '关注歌手A', albumSize: 5 }] };
        }
        return { code: 200, count: 2, hasMore: false, data: [{ id: 302, name: '关注歌手B', albumSize: 3 }] };
      }
      if (path === '/api/album/sublist') {
        return { code: 200, count: 1, hasMore: false, data: [{ id: 401, name: '收藏专辑A', artist: { id: 301, name: '关注歌手A' }, publishTime: 1700000000000 }] };
      }
      if (path === '/api/toplist') {
        return { code: 200, list: [{ id: 19723756, name: '飙升榜', updateFrequency: '每天更新', coverImgUrl: 'https://p1.music.126.net/top.jpg' }] };
      }
      if (path === '/api/v1/radio/get') {
        return { code: 200, data: [{ id: 8001, name: '漫游曲-' + (data.mode || 'DEFAULT'), dt: 180000, ar: [{ id: 1, name: '歌手' }], al: { id: 10, name: '专' } }] };
      }
      if (path === '/api/user/playlist') {
        return { code: 200, more: false, playlist: [likedPlaylist, ownPlaylist, foreignPlaylist] };
      }
      if (path === '/api/v6/playlist/detail') {
        const pid = Number(data.id);
        const found = [likedPlaylist, ownPlaylist, foreignPlaylist].find(p => p.id === pid);
        return { code: 200, playlist: found };
      }
      if (path === '/api/v3/song/detail') {
        return { code: 200, songs: ownPlaylist.tracks };
      }
      if (path === '/api/playlist/update') {
        ownPlaylist.name = data.name;
        ownPlaylist.description = data.desc;
        return { code: 200 };
      }
      if (path === '/api/v1/playlist/manipulate/tracks') {
        return { code: 200, count: 2 };
      }
      if (path === '/api/v1/cloud/get') {
        return { code: 200, count: cloudSongs.length, hasMore: false, size: 38000000, maxSize: 1000000000, data: cloudSongs };
      }
      if (path === '/api/v1/album/901') {
        return {
          code: 200,
          album: { id: 901, name: '封面保留测试专辑', picUrl: 'https://p1.music.126.net/album-cover.jpg' },
          songs: [{ id: 9001, name: '缺封面曲目', dt: 180000, ar: [{ id: 1, name: '歌手' }], al: { id: 901, name: '', picUrl: null } }]
        };
      }
      if (path === '/api/song/enhance/player/url/v1') {
        const ids = JSON.parse(data.ids || '[]');
        return { code: 200, data: ids.map(songId => ({ id: Number(songId), code: 200, url: 'https://m7.music.126.net/' + songId + '.mp3', br: 320000, type: 'mp3', time: 180000 })) };
      }
      if (path === '/api/cloud/del') {
        const removed = new Set(JSON.parse(data.songIds).map(String));
        cloudSongs = cloudSongs.filter(s => !removed.has(String(s.songId)));
        return { code: 200 };
      }
      return { code: 200 };
    }
  });

  const app = env.window.NiceNCM;
  await app.start();
  const sdk = await app.whenReady();

  // 1. Followed artists pagination + subscribed albums + toplists.
  const p1 = await sdk.artists.listFollowed({ limit: 30, offset: 0 });
  assert.equal(p1.items.length, 1);
  assert.equal(p1.more, true);
  const p2 = await sdk.artists.listFollowed({ limit: 30, offset: p1.nextOffset });
  assert.equal(p2.items[0].name, '关注歌手B');
  assert.equal(p2.more, false);

  const subAlbums = await sdk.albums.listSubscribed();
  assert.equal(subAlbums.items.length, 1);
  assert.equal(subAlbums.items[0].name, '收藏专辑A');

  const albumDetail = await sdk.albums.get(901);
  assert.equal(albumDetail.items[0].al.picUrl, 'https://p1.music.126.net/album-cover.jpg', '曲目缺少封面时不应覆盖专辑 meta.picUrl');
  assert.equal(albumDetail.items[0].al.name, '封面保留测试专辑');

  const toplists = await sdk.recommendations.getToplists();
  assert.equal(toplists.length, 1);
  assert.equal(toplists[0].name, '飙升榜');

  // 2. Playlist update + protections on liked/foreign playlists.
  const updated = await sdk.playlists.update(5001, { name: '新歌单名', description: '更新后的简介' });
  assert.equal(updated.name, '新歌单名');
  assert.equal(updated.description, '更新后的简介');
  await assert.rejects(() => sdk.playlists.update(5000, { name: '改红心' }), err => err.code === 'PLAYLIST_PROTECTED');
  await assert.rejects(() => sdk.playlists.update(6001, { name: '改他人' }), err => err.code === 'PLAYLIST_NOT_OWNED');

  // 3. Batch add/remove tracks in one API request.
  await sdk.playlists.addTracks(5001, ['1001', '1002', '1001']);
  const addCall = calls.filter(c => c.path === '/api/v1/playlist/manipulate/tracks').at(-1);
  assert.equal(addCall.data.op, 'add');
  assert.equal(addCall.data.trackIds, '[1001,1002]', '批量去重后一次提交');

  await sdk.playlists.removeTracks(5001, [1001, 1002]);
  const delCall = calls.filter(c => c.path === '/api/v1/playlist/manipulate/tracks').at(-1);
  assert.equal(delCall.data.op, 'del');
  assert.equal(delCall.data.trackIds, '[1001,1002]');

  // 4. Library session integration: roaming modes + cloud delete + followedArtists/subscribedAlbums/toplists.
  const session = sdk.music.createSession({ persist: false });
  const lib = session.view.library;
  await session.view.initialized;

  await lib.load('roaming', 'EXPLORE');
  assert.equal(lib.getState().roaming.meta.mode, 'EXPLORE');
  assert.equal(lib.getState().roaming.key, 'EXPLORE');
  assert.equal(lib.getState().roaming.items[0].name, '漫游曲-EXPLORE');
  await session.view.play(lib.getState().roaming.items[0], { queue: lib.getState().roaming.items, source: 'roaming', dynamic: true });
  assert.equal(lib.getState().roaming.key, 'EXPLORE', '播放漫游歌曲同步动态队列后不应覆盖 roaming.key');

  await lib.load('toplists');
  assert.equal(lib.getState().toplists.items[0].name, '飙升榜');

  await lib.load('followedArtists');
  await lib.load('followedArtists', 'followedArtists', true);
  assert.equal(lib.getState().followedArtists.items.length, 2);

  await lib.load('subscribedAlbums');
  assert.equal(lib.getState().subscribedAlbums.items.length, 1);

  await lib.load('cloud');
  assert.equal(lib.getState().cloud.items.length, 2);
  await lib.deleteCloudSongs([lib.getState().cloud.items[0]]);
  assert.equal(lib.getState().cloud.items.length, 1);
  assert.equal(lib.getState().cloud.items[0].id, '7002');

  await session.dispose();
});
