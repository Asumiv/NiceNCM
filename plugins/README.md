# NiceNCM 插件开发

[项目首页](../README.md) · [音乐 SDK 与调试](../docs/development.md) · [内置插件源码](NiceNCM/main.js)

## 第一个插件

使用包含本地插件加载器的构建。以 `cloudmusic.exe` 所在目录为起点，新建下面两个 UTF-8 文件。无需 Node.js 或重新打包 DLL。

```text
cloudmusic.exe
NiceNCM/
└── Plugins/
    └── TrackLog/
        ├── manifest.json
        └── main.js
```

**manifest.json**

```json
{
  "manifest_version": 1,
  "slug": "TrackLog",
  "name": "曲目日志",
  "version": "1.0.0",
  "description": "记录界面模式，在 Spotify 模式下记录切歌。",
  "injects": { "Main": [{ "file": "main.js" }] }
}
```

**main.js**

```js
plugin.onLoad(({ manifest, sdk, ui }) => {
  console.log(manifest.name, 'SDK', sdk.version, ui.mode);
  const player = ui.music?.player;
  if (!player) return;

  let lastId;
  function show({ song }) {
    if (song?.id === lastId) return;
    lastId = song?.id;
    if (song) console.log('当前曲目', song.name, song.id);
  }
  show(player.getState());
  const unsubscribe = player.subscribe(show);
  window.addEventListener('pagehide', unsubscribe, { once: true });
});
```

从托盘退出并重启客户端。按 `Ctrl + Shift + P` 打开「插件管理」，应看到「曲目日志」已加载。在 Spotify 模式下切歌，页面控制台会输出歌名和 ID。原版只输出启动信息。

## 加载规则与排错

- 每个插件占一个直接子目录。扫描器跳过缺少清单的目录和符号链接、目录联接。所有插件的清单和同层 `.js` 文件合计最多 16 MiB。请只安装可信代码，插件与页面共享权限。
- `manifest_version` 固定为数字 1。`name` 和 `version` 为非空字符串，`description` 可选。`slug` 默认取目录名，须以英文字母或数字开头，后续可包含英文、数字、点、下划线和短横线。保持唯一且稳定，启用状态依赖它。核心标识 `NiceNCM` 已占用。
- `injects.Main` 是非空数组，按顺序列出同层脚本的文件名，大小写须一致。各脚本有独立作用域，共享 `plugin`，使用普通 JavaScript，不能直接写模块导入。至少同步注册一个 `plugin.onLoad` 回调。
- 内置插件先注册，本地插件按目录名排序。DOM 就绪后依次执行已启用插件，逐个等待回调返回的 Promise。避免在回调中等待 `NiceNCM.start()` 或 `ready`，否则启动会卡住。
- 清单、重名和入口文件错误显示为「导入失败」。脚本异常显示为加载失败。重试沿用本次启动读取的代码，修改文件或移除目录后须完全重启。开关在下次页面加载时生效。

## 框架接口

| 调用 | 返回值或行为 |
| --- | --- |
| `plugin.onLoad(fn)` | 注册 `fn(plugin)`，返回插件对象。可读 `plugin.manifest`、`plugin.sdk`、`plugin.ui` |
| `plugin.sdk.whenReady(timeout = 5000)` | 等待桌面接口，毫秒超时，成功返回解析为 SDK 的 Promise |
| `plugin.ui.mode`、`plugin.ui.colorScheme` | `original` / `spotify`，以及 `light` / `dark` |
| `window.NiceNCM.getStatuses()`、`getStatus(slug)` | 全部状态数组或单项，单项有 `slug, manifest, status, error`，未找到返回 `undefined` |
| `window.NiceNCM.on(event, fn)` | 返回取消订阅函数。可监听 `plugin:loading`、`plugin:loaded`、`plugin:error`、`plugin:retry`（含 slug）和 `ready`（含 plugins） |
| `window.NiceNCM.pluginEnabled(slug)`、`setPluginEnabled(slug, enabled)` | 查询或设置下次加载开关，核心始终启用 |
| `window.NiceNCM.retry(slug)` | 重新执行插件，返回 `Promise<boolean>`，停用或加载中会拒绝 |

## 音乐接口（SDK 17）

下面的 `sdk` 指 `plugin.sdk`。访问桌面服务前先等就绪。网络请求可能因未登录、权限或服务异常失败。仅在用户明确操作时调用写入接口。

```js
plugin.onLoad(async ({ sdk }) => {
  await sdk.whenReady();
  const page = await sdk.songs.search('夜曲', { limit: 5, offset: 0 });
  const song = page.items[0];
  if (song) console.log(song.name, await sdk.songs.getLyrics(song.id, { wordTimed: true }));
});
```

| 模块 | 常用调用 |
| --- | --- |
| `sdk.account` | `getCurrent()` 获取当前账号，含 `userId` |
| `sdk.songs` | `get(id)`、`getMany(ids)`、`search(keyword, { limit, offset })`，搜索返回含 `items, total, more` 的对象 |
| `sdk.songs` | `getLyrics(id, { wordTimed: true })`、`getUrl(id, 'standard')`、`getLikedIds()`、`setLiked(id, true)` |
| `sdk.artists`、`sdk.albums` | 均有 `get(id)`、`search(keyword, options)`。歌手另有 `getSongs(id, options)`、`getAlbums(id, options)` |
| `sdk.playlists` | `getLiked()`、`listByUser(userId, options)`、`getTracks(id, { limit, offset })`、`searchTracks(id, keyword, options)`、`addTrack(id, songId)`、`removeTrack(id, songId)` |
| `sdk.recommendations` | `getDailySongs()`、`getRecommendedPlaylists()`、`getPrivateRadar()` |
| `sdk.comments` | `getHot(songId)`、`getLatest(songId)`、`getReplies(songId, commentId)`，把返回的非空 `next` 作为最后一个参数翻页 |
| `sdk.settings` | `getPlayback()`、`setPlayback(patch)`、`getNowPlaying()`、`setNowPlaying(patch)` |

## 操作当前播放器

先检查 `const music = plugin.ui.music`。仅 Spotify 界面提供此会话，原版下可能为 `undefined`。复用已有会话，避免抢占播放。

| 调用 | 用途 |
| --- | --- |
| `music.player.getState()`、`music.player.subscribe(fn)` | 读取或监听含 `song, queue, playback` 的状态，订阅返回取消函数 |
| `music.player.toggle()`、`pause()`、`resume()`、`next()`、`previous()` | 切换播放、暂停、继续、上下曲，均从 `music.player` 调用 |
| `music.player.seek(seconds)`、`music.setVolume(value)` | 跳转到指定秒数，音量范围 0 到 1 |
| `music.lyrics.getState()`、`music.lyrics.setVisible(true)` | 读取歌词状态或显示歌词 |
