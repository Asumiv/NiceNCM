# NiceNCM 插件开发

[项目首页](../README.md) · [音乐 SDK 与调试](../docs/development.md) · [内置插件源码](NiceNCM/main.js)

[官方示例与安装包](https://github.com/Asumiv/NiceNCM-Plugins/tree/main/examples) · [SDK 中文手册](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/SDK.md) · [播放器订阅示例](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/TrackPanel/main.js) · [异步搜索示例](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/SongSearch/main.js)

想直接运行完整示例，可以从 [插件自检（ApiDemo）](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ApiDemo/README.md) 或 [第三方主题示例（ThemeDemo）](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ThemeDemo/README.md) 开始。查看 [manifest.json](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ApiDemo/manifest.json) 了解权限与 `min_nicencm_version` 声明，查看 [main.js](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ApiDemo/main.js) 了解如何创建设置面板、监听目录变化、调用原生接口，以及在热重载时清理资源。

准备发布时，请按 [NiceNCM-Plugins 上架指南](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md) 提交插件信息。该仓库的 `examples/` 存放官方示例，`plugins/` 存放市场条目。客户端本地插件仍放在网易云音乐安装目录的 `NiceNCM/Plugins/`。

## 第一个插件

请使用 NiceNCM v0.9.0 或更高版本。以 `cloudmusic.exe` 所在目录为起点，新建下面两个 UTF-8 文件。无需 Node.js 或重新打包 DLL。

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
  plugin.onUnload(unsubscribe);
});
```

按 `Ctrl + Shift + P` 打开「插件管理」，点击「重新扫描」，应看到「曲目日志」已加载。在 Spotify 模式下切歌，页面控制台会输出歌名和 ID。原版只输出启动信息。

## 加载规则与排错

- 每个插件占一个直接子目录或一个压缩包。扫描器跳过缺少清单的目录和符号链接、目录联接。压缩包文件、目录内清单和同层 `.js` 文件的读取预算合计 16 MiB。请只安装可信代码，插件与页面共享权限。
- `manifest_version` 固定为数字 1。`name` 和 `version` 为非空字符串，`description` 可选；可选填 `min_nicencm_version`（如 `"0.14.0"`，`X.Y.Z` 格式），宿主版本低于要求时会拒绝加载并提示升级。`slug` 默认取目录名，须以英文字母或数字开头，后续可包含英文、数字、点、下划线和短横线。保持唯一且稳定，启用状态依赖它。核心标识 `NiceNCM` 已占用。
- `injects.Main` 是非空数组，按顺序列出同层脚本的文件名，大小写须一致。各脚本有独立作用域，共享 `plugin`，使用普通 JavaScript，不能直接写模块导入。至少同步注册一个 `plugin.onLoad` 回调。
- 内置插件先注册，本地插件按目录名排序。DOM 就绪后依次执行已启用插件，逐个等待回调返回的 Promise。避免在回调中等待 `NiceNCM.start()` 或 `ready`，否则启动会卡住。
- 清单、重名和入口文件错误显示为「导入失败」。脚本异常显示为加载失败。重试沿用已读入的代码。改动文件后请重新扫描。普通启用开关在下次页面加载时生效。

### 插件诊断（源码版）

打开「控制中心 → 插件管理」，展开「插件诊断」。这里显示当前 NiceNCM 核心版本、主题 SDK 版本和支持的清单版本，供开发者与插件的兼容性声明对照。

| 提示 | 处理方式 |
| --- | --- |
| `manifest_version` 不兼容 | 当前只接受数字 `1`，使用符合 NiceNCM 清单格式的插件包。 |
| `min_nicencm_version` 格式无效或宿主版本过低 | 使用 `X.Y.Z` 格式（不含 `v` 前缀）；若宿主版本不满足要求，请升级 NiceNCM 或选择较早的插件版本。 |
| 主题 API 不兼容 | 主题的 `apiVersion` 必须与当前 SDK 数值版本相等；注册时使用 `plugin.sdk.version`，并确认主题代码已适配对应 SDK。 |
| 主题注册失败 | 检查 ID 是否有效且唯一，是否已提供 `mount` 方法。 |
| 导入、扫描或加载异常 | 核对包名、清单、脚本入口及错误详情，修复文件后重新扫描。 |

诊断记录包含时间、插件 slug 或来源文件名、失败阶段及简短消息。覆盖导入、扫描、加载、加载后回调（`onAllPluginsLoaded`）、卸载回调、目录监听及插件设置面板渲染等框架已捕获的异常；相同来源、阶段及消息连续出现时合并计数。它不是全局 JavaScript 错误捕获器，插件自行注册的任意异步回调仍需自行处理异常、使用控制台调试。

历史最多保留 50 条，按最近发生时间倒序展示；消息最多保留 500 个字符，来源最多 120 个字符。不持久化、不上传，页面重载后清空。手动清空只清除历史，不会更改插件状态或当前扫描失败提示。重试成功、卸载插件后仍可查看本页历史。向他人共享日志前请检查插件抛出的消息中是否含有敏感内容。

## 压缩包与热重载

在「控制中心 → 插件管理」中点击「选择插件包…」或直接把 `TrackLog.zip` / `TrackLog.plugin` 拖入导入区即可一键安装（导入前会在内存校验清单与脚本）；也可以手动放进 `NiceNCM/Plugins/` 后点击「重新扫描」。已安装的本地插件支持在卡片中二次确认卸载。清单可以位于包根目录或一级子目录，入口脚本与清单同层。每包只允许一个清单，最多 256 个条目，单包导入上限 8 MiB，所有包声明的解压大小合计最多 16 MiB。运行时在内存里解压，不写回安装目录。不要同时保留同 slug 的文件夹和压缩包。

点击「重新扫描」或调用 `await window.NiceNCM.reloadPlugins()`。勾选「自动重载变更」后约每 1.5 秒检查一次。新增插件会加载，删除时会清理，内容相同的插件保持运行。更新时清单解析失败会保留同来源的旧实例，脚本执行失败则显示错误。

用 `plugin.onUnload(fn)` 注册清理操作，例如取消订阅、移除 DOM 或停止定时器。重试、替换、移除时按注册的相反顺序执行并等待回调。旧插件留下的任意全局副作用无法自动撤销。页面关闭时异步清理不保证完成。

## 文件系统和原生接口

在清单中按需添加 `"permissions": ["fs", "native"]`。两个权限默认关闭。在插件管理卡片中勾选「读写插件数据」或「调用原生接口」。启动时因权限不足而失败的插件，授权后点击「重新加载」。权限按 slug 保存，撤销后新的 SDK 请求会被拒绝。插件同页运行，开关只约束 SDK 调用，无法作为恶意脚本的安全沙箱。

```js
plugin.onLoad(async ({ fs, native_plugin }) => {
  await fs.mkdir('cache');
  await fs.writeFileText('cache/status.txt', '已加载');
  console.log(await fs.readFileText('cache/status.txt'));
  const stop = await fs.watchDirectory('cache', entries => console.log(entries));
  // 卸载时自动停止监听，也可以提前调用 stop()。
  const names = await native_plugin.getRegisteredAPIs();
  if (names.includes('display.primary')) {
    console.log(await native_plugin.call('display.primary'));
  }
});
```

文件方法从 `plugin.fs` 或 `betterncm.fs` 调用，均返回 Promise。路径相对于 `%LOCALAPPDATA%/NiceNCM/PluginData/<slug 的十六进制编码>/`，空字符串表示根目录。slug 最长 96 个字符，单个文件最多 256 KiB。拒绝绝对路径、上级目录和重解析点。写入前先创建父目录。

| 方法 | 结果 |
| --- | --- |
| `readDir(path)`、`exists(path)` | 直接子项名称数组、是否存在 |
| `mkdir(path)`、`rename(from, to)`、`remove(path)` | 递归建目录、移动到未占用的目标、移除单个文件或空目录。返回布尔值 |
| `readFileText(path)`、`writeFileText(path, text)` | UTF-8 字符串读写，写入会覆盖 |
| `readFile(path)`、`writeFile(path, data)` | 读出 Blob，写入接受 Blob、ArrayBuffer、Uint8Array 或字符串 |
| `watchDirectory(path, fn)` | 约每秒比较一次直接子项，变更后回调收到含 name、directory、size、modified 的列表。返回取消函数，可能合并短时间内的多次变化 |

从 `plugin.native_plugin` 或 `betterncm.native_plugin` 调用 `getRegisteredAPIs()` 获取名称列表，用 `call(name, arg)` 调用。两者均返回 Promise。当前支持：
- `system.uptime`：返回系统启动以来的毫秒数；
- `system.platform`：返回 `{ os, arch, dpi }`；
- `display.primary`：返回主屏幕的 `{ width, height }`；
- `display.all`：返回所有显示器的位置、尺寸与工作区数组；
- `clipboard.readText` / `clipboard.writeText`：读写纯文本剪贴板（写入时通过第二参数传入文本或 `{ text }`，单次最大 32K 字符）。

未知名称、无权限或文件操作失败会拒绝 Promise。没有任意 DLL 加载或命令执行入口。

## 注册第三方主题

插件可以通过 `plugin.themes.register(theme)` 注册自定义主题界面，并在控制中心「主题界面」中自动出现对应卡片（插件热重载或卸载时会自动注销）：

```js
plugin.onLoad(() => {
  plugin.themes.register({
    id: 'my-minimal',
    name: '极简播放',
    description: '自定义第三方主题示例',
    apiVersion: plugin.sdk.version,
    fields: {
      appearance: { type: 'select', label: '外观', default: 'dark', options: { dark: '深色', light: '浅色' } }
    },
    mount({ root, sdk, music, theme }) {
      root.innerHTML = '<div style="padding:24px;color:#fff">Hello ' + theme.name + '</div>';
      return () => {};
    }
  });
});
```

## 框架接口

| 调用 | 返回值或行为 |
| --- | --- |
| `plugin.onLoad(fn)` | 注册 `fn(plugin)`，返回插件对象。可读 `plugin.manifest`、`plugin.sdk`、`plugin.ui` |
| `plugin.sdk.whenReady(timeout = 5000)` | 等待桌面接口，毫秒超时，成功返回解析为 SDK 的 Promise |
| `plugin.ui.mode`、`plugin.ui.colorScheme`、`plugin.ui.accentColor` | `original` / `spotify` / `apple`，`light` / `dark`，以及当前主题强调色 |
| `window.NiceNCM.getStatuses()`、`getStatus(slug)` | 全部状态数组或单项，单项有 `slug, manifest, status, error`，未找到返回 `undefined` |
| `window.NiceNCM.on(event, fn)` | 返回取消订阅函数。可监听 `plugin:loading`、`plugin:loaded`、`plugin:error`、`plugin:retry`（含 slug）和 `ready`（含 plugins） |
| `window.NiceNCM.pluginEnabled(slug)`、`setPluginEnabled(slug, enabled)` | 查询或设置下次加载开关，核心始终启用 |
| `window.NiceNCM.retry(slug)` | 重新执行插件，返回 `Promise<boolean>`，停用或加载中会拒绝 |

## 设置、工具与插件间调用

以下接口参考 [Chromatic 插件结构](https://github.com/std-microblock/chromatic/wiki/插件的基本结构) 和 [JavaScript API](https://github.com/std-microblock/chromatic/wiki/JavaScript-API)。这些接口从 v0.9.0 起可用。

将第一个示例的 `main.js` 换成下列代码。进入「插件管理 → 曲目日志 → 插件设置」，勾选后收起再展开，选项会保留。

```js
plugin.onLoad(function () {
  this.mainPlugin.isEnabled = () => plugin.getConfig('enabled', true);
});

plugin.onConfig(() => {
  const input = dom('input', { type: 'checkbox', checked: plugin.mainPlugin.isEnabled() });
  input.onchange = () => plugin.setConfig('enabled', input.checked);
  return dom('label', {}, input, ' 允许记录曲目');
});
```

其他插件可以在自己的 `main.js` 中读取这个开关。每个插件仍须注册 `onLoad`。

```js
plugin.onLoad(() => console.log('等待其他插件'));
plugin.onAllPluginsLoaded(() => {
  console.log('曲目日志开关', loadedPlugins.TrackLog?.isEnabled());
});
```

| 接口 | NiceNCM 的行为 |
| --- | --- |
| `plugin.onConfig(fn)` | 每次展开设置时调用，传入当前插件，返回 HTML 元素或解析为元素的 Promise |
| `plugin.getConfig(key, fallback)`、`plugin.setConfig(key, value)` | 按 slug 区分的 localStorage 配置，支持 JSON 值。读取缺失时返回默认值，写入失败抛出异常。共享页面内不要存放密钥 |
| `plugin.onAllPluginsLoaded(fn)` | 全部插件尝试加载后执行。重试时只执行重试插件的新回调。通过 `plugin.loadedPlugins[slug]` 读取成功插件的 `mainPlugin` |
| `plugin.utils.dom(tag, settings, ...children)` | 创建元素，支持 class 数组、style 对象、DOM 属性和子节点 |
| `plugin.utils.waitForElement(selector, interval, timeout)`、`waitForFunction(fn, interval, timeout)` | 默认每 100 ms 检查一次，10 秒未满足返回 null。选择器只查询当前 document，不穿透 Shadow DOM |
| `plugin.utils.delay(ms)`、`debounce(fn, ms)` | 延时 Promise、末次触发的防抖函数 |
| `plugin.app.readConfig`、`writeConfig` | 对应当前插件的 getConfig、setConfig |
| `plugin.app.getVersion()`、`isLightTheme()`、`setRoundedCorner(enabled)` | NiceNCM 核心版本、界面浅色偏好、请求设置窗口圆角。圆角依赖桌面桥接，窗口状态变化可能覆盖设置 |
| `plugin.ncm.getNCMFullVersion()`、`getNCMVersion()`、`getNCMBuild()` | 从客户端 APP_CONF.appver 读取完整版本、前三段版本、第四段构建号，缺失时返回空字符串 |

本地脚本可直接使用 `dom`、`loadedPlugins` 和 `betterncm`，仅在脚本作用域内提供。只支持本文列出的成员。依赖全局 `window.betterncm_native`、任意路径访问或截屏的插件需要适配。

## 音乐接口（SDK 17 · v1.0 公开契约）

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
| `sdk.songs` | `get(id)`、`getMany(ids)`、`search(keyword, { limit, offset })`、`hotSearches()`，搜索返回含 `items, total, more` 的对象 |
| `sdk.songs` | `getLyrics(id, { wordTimed: true })`、`getUrl(id, 'standard')`、`getLikedIds(options)`、`setLiked(id, true)` |
| `sdk.artists`、`sdk.albums` | 均有 `get(id)`、`search(keyword, options)`。歌手另有 `getSongs(id, options)`、`getAlbums(id, options)`、`getSimilar(id)`、`getStats(id)`、`setFollowed(id, followed)` |
| `sdk.playlists` | `getLiked()`、`create(name, { privacy })`、`remove(id)`、`subscribe(id, subscribed)`、`listByUser(userId, options)`、`listCreated(options)`、`listSubscribed(options)`、`search(keyword, options)`、`getTracks(id, options)`、`syncTracks(id, onUpdate)`、`searchTracks(id, keyword, options)`、`addTrack(id, songId)`、`removeTrack(id, songId)` |
| `sdk.listening` / `sdk.recentTracks` | `listening.open(owner)` 读取只读听歌统计（`period` / `month` / `history`）、`recentTracks.list(owner)` 读取本机最近播放 |
| `sdk.shortcuts.app` | `list()`、`get(id)`、`set(id, binding)`、`reset(id)`、`resetAll()`、`matches(id, event)`、`subscribe(fn)` |
| `sdk.cloud` | `list({ offset, limit })` 分页读取音乐网盘，`select(items, query, order)` 筛选与排序 |
| `sdk.recommendations` | `getDailySongs()`、`getRecommendedPlaylists()`、`getPrivateRadar()`、`getPrivateRoaming()`、`getHeartMode({ songId, playlistId })` |
| `sdk.comments` | `getHot(songId)`、`getLatest(songId)`、`getReplies(songId, commentId)`、`setLiked(songId, commentId, liked)`、`send(songId, content)`、`reply(songId, commentId, content)`、`remove(songId, commentId)` |
| `sdk.settings` | `getPlayback()`、`setPlayback(patch)`、`getNowPlaying()`、`setNowPlaying(patch)` |

## 操作当前播放器

先检查 `const music = plugin.ui.music`。Spotify 与 Apple Music 主题界面均提供此会话，原版下可能为 `undefined`。复用已有会话，避免抢占播放。

| 调用 | 用途 |
| --- | --- |
| `music.player.getState()`、`music.player.subscribe(fn)` | 读取或监听含 `song, queue, playback` 的状态，订阅返回取消函数 |
| `music.player.toggle()`、`pause()`、`resume()`、`next()`、`previous()` | 切换播放、暂停、继续、上下曲，均从 `music.player` 调用 |
| `music.player.seek(seconds)`、`music.setVolume(value)` | 跳转到指定秒数，音量范围 0 到 1 |
| `music.lyrics.getState()`、`music.lyrics.setVisible(true)` | 读取歌词状态或让会话开始加载歌词。显示由主题负责 |
