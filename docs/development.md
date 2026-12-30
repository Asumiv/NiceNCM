# NiceNCM 开发指南

[返回项目首页](../README.md) · [第三方说明](../THIRD_PARTY.md)

## 工作方式

1. **代理加载**：`cloudmusic.dll` 静态导入 `MSIMG32.dll`。放在 `cloudmusic.exe` 同目录的
   `msimg32.dll` 先加载并转发系统 `System32\msimg32.dll` 的 5 个导出函数，再在浏览器进程
   安装 Hook（渲染/GPU 子进程只做透明转发）。
2. **CEF Hook**：包装浏览器创建路径与 `cef_load_handler_t::on_load_start`，在主框架加载
   `orpheus://orpheus/pub/app.html` 时注入内嵌运行时。
3. **音乐 SDK 启动**：运行时依次装载 `src/sdk/*.js` 的账号、歌词、播放、缓存等模块，
   暴露 `window.NiceNCM.sdk`（`sdkVersion = 17`）。
4. **前端接管**：原版模式下照常启动原界面并捕获一次客户端 `storage.init` 的存储配置
   （下载目录、缓存目录、容量），此步骤不读取账号凭据。点击 Spotify、Apple Music 或 YouTube Music
   切换后写入模式标记并重载；下次启动时，NiceNCM 等原文档提交完成后把文档替换为空白
   宿主，通过多主题注册表挂载 `themes/Spotify/theme.js`、`themes/AppleMusic/theme.js` 或 `themes/YouTubeMusic/theme.js`。
   如果接管超时、启动中断或缺少存储配置，会自动恢复原版并显示原因。
5. **内部桥接与 NowPlaying**：浏览器进程内的 `native/now_playing.cpp` 启动时在 `127.0.0.1:0`
   绑定操作系统分配的随机空闲回环端口，并通过 `window.__NiceNCMBridgePort` 注入运行时，
   专供带随机进程令牌的 `/nicencm/*` 内部桥接请求（SMTC、桌面歌词、本地插件、更新检查、窗框等）使用，
   不再与外部固定端口冲突。NowPlaying 网页 API（`/api/*`）仅在开启时独立绑定用户配置的端口（默认 `9863`）。

   `src/sdk/now-playing-transport.js` 通过本机回环 HTTP 连接该服务。

### 客户端外的安全模式

本版在主进程启动 NiceNCM 功能前检查与模块同目录的 `NiceNCM.safe-mode`。存在该项时只保留系统转发，不初始化 NiceNCM 的界面、内部桥接、插件或后台服务。正常模式不创建标记；不能确认标记是否存在时保守地跳过扩展。安装器只创建和删除普通空目录，不递归清理、不重置偏好、不结束或启动客户端。设置在本安装的下一次完整启动生效，更新不会清除该标记。原有 `NICENCM_DISABLED` 进程环境开关依然独立生效。

这与控制中心选择「原版」不同：后者仍会运行 NiceNCM。页面自身处理启动异常或超时的现有回退逻辑不变；进程崩溃、断电或用户退出不会被自动认定为插件故障。

### 安装前备份和还原

手动安装遇到无法识别为 NiceNCM 的同名文件时，安装器先在客户端目录创建 `msimg32.dll.NiceNCM.bak` 和 `msimg32.dll.NiceNCM.bak.sha256`。替换前再次核对备份和目标内容。有不同的备份、异常路径或内容变化时停止替换。更新已识别的 NiceNCM 不会覆盖这份备份。

普通卸载保留备份与设置。只有备份校验通过，且当前目标属于 NiceNCM 或已不存在时，才显示还原按钮。还原需要用户确认，不会自动启动客户端。本地摘要可检测意外损坏，不能证明文件来源。自动更新仅处理指定目录中已识别的 NiceNCM。

## 本地插件

[插件自检示例（ApiDemo）](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ApiDemo/README.md) 包含安装步骤和复测方法，可用于验证文件读写、目录监听、原生调用及热重载。

主页面加载时，`native/plugins.h` 从 `cloudmusic.exe` 同级的 `NiceNCM/Plugins` 读取插件文件夹和压缩包。`src/local-plugins.js` 在内存里解压并校验清单，注册本地插件。重新扫描通过带客户端令牌的回环接口请求新快照。自动模式定期比较文件名、大小和修改时间，只在变化时重新读取内容。

`native/plugins.cpp` 负责数据文件操作和原生调用白名单。扩展原生接口时同步更新 `apis`、`call` 和 `test/native/plugins-native.cpp`。运行 `node tools/build.mjs --check-plugins` 构建 DLL 并执行 Windows 原生测试，再运行 `npm test`。目录布局、示例和权限约定见 [插件开发 README](../plugins/README.md)。

### 插件诊断与版本校验

- `src/framework.js` 按本页面会话保存最多 50 条诊断记录，结构为 `{ at, source, phase, message, count }`。`at` 是最新发生时间（Unix 毫秒），`count` 为连续重复次数。读取 `NiceNCM.getPluginDiagnostics()` 返回倒序的记录副本；`NiceNCM.clearPluginDiagnostics()` 仅清空日志；`plugins:diagnostics` 事件在历史变化时触发。这些是宿主调试接口，不属于冻结版 `plugin.sdk` v1.0 音乐接口契约。
- `src/local-plugins.js` 记录扫描、导入及相应生命周期异常；在注册插件前验证 `manifest_version` 和可选的 `min_nicencm_version`。`src/ui/frontend.js` 验证主题 `apiVersion` 与 `NiceNCM.sdkVersion` 一致，避免错误注册。
- `src/ui/control-center.js` 在「插件管理」内以纯文本显示诊断记录、当前环境版本和插件声明的最低版本。清空历史不影响插件当前状态。测试见 [验证指南](verification.md#浏览器交互测试)。

## 音乐 SDK

编写本地插件时，先读 [SDK 中文手册](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/SDK.md)。普通插件可从 `plugin.ui.music` 获取现有会话。

[NiceNCM-Plugins/examples](https://github.com/Asumiv/NiceNCM-Plugins/tree/main/examples) 包含示例源码、独立安装包和打包脚本。修改宿主接口后，按[官方插件示例验证步骤](verification.md#官方插件示例)检查兼容性。修改示例或提交插件索引，请在 [NiceNCM-Plugins](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md) 发起 PR。

以下示例供页面控制台使用。在插件的 `onLoad` 内请直接等待 `plugin.sdk.whenReady()`，等待 `NiceNCM.start()` 会造成循环等待。

```js
await NiceNCM.start();
const sdk = await NiceNCM.whenReady(); // 等待 native channel 就绪

// 账号、歌曲、歌词与推荐
const me = await sdk.account.getCurrent();
const found = await sdk.songs.search('关键词', { limit: 30, offset: 0 });
const lyrics = found.items.length ? await sdk.songs.getLyrics(found.items[0].id, { wordTimed: true }) : null;
const daily = await sdk.recommendations.getDailySongs();

// 歌单
const liked = await sdk.playlists.getLiked();
const tracks = liked ? await sdk.playlists.getTracks(liked.id, { limit: 100, offset: 0 }) : [];
if (liked) await sdk.playlists.syncTracks(liked.id, snapshot => {
  console.log('已同步', snapshot.songs.length, '/', snapshot.total);
});

// 复用主题正在使用的会话。原版界面没有此会话。
const music = NiceNCM.ui.music;
if (music) {
  await music.initialized;
  console.log(music.player.getState().song?.name, music.lyrics.getState().status);
}
```

主要接口分组：

| 分组 | 能力 |
| --- | --- |
| `sdk.account` | 当前登录账号 |
| `sdk.songs` | 详情、批量、搜索、热搜 `hotSearches`、歌词、喜欢列表/状态、取播放地址（`standard/exhigh/lossless/hires/jyeffect/vivid/jymaster/sky`） |
| `sdk.artists` | 详情及热门歌曲 `get`、分页 `getSongs` / `getAlbums`、相似歌手 `getSimilar`、粉丝与关注状态 `getStats`、关注操作 `setFollowed`、搜索 `search` |
| `sdk.albums` | 专辑信息与曲目 `get`、搜索 `search` |
| `sdk.playlists` | 详情、分页、新建/删除自建歌单（`create` / `remove`）、收藏/取消收藏歌单（`subscribe`）、已创建/已收藏列表（`listCreated` / `listSubscribed`）、喜欢歌单、增删曲目、分片同步与断点缓存、歌单内搜索、在线歌单搜索 |
| `sdk.listening` / `sdk.recentTracks` | 公开只读本机听歌统计（`open(owner)`、`dayKey`、`bounds`）与本机最近播放列表（`list(owner)`），供第三方主题直接构建报告视图 |
| `sdk.cloud` | `list({ offset, limit })` 分页读取音乐网盘，`select(items, query, order)` 搜索和排序 |
| `sdk.comments` | 热门、最新、楼中楼、点赞、发表评论、回复和删除自己的评论 |
| `sdk.recommendations` | 每日推荐、推荐歌单、私人雷达、私人漫游、心动模式 |
| `sdk.lyrics` | 歌词会话：逐字/翻译/音译、TTML 优先、LRCLIB 兜底、当前行、行内进度、可见性、重试 |
| `sdk.localMusic` | 本地路径校验、文件选择/drag-drop/打开方式事件、同目录 LRC、封面、元数据 |
| `sdk.player` / `sdk.playback` | 队列、随机、单曲循环、下一首插入、拖拽排序、续接推荐、原生加载/暂停/续播/进度/音量 |
| `sdk.persistence` | 队列、曲目、进度、音量的账号级恢复；默认恢复后暂停 |
| `sdk.settings` | 播放设置（`getPlayback/setPlayback`）与 NowPlaying 开关（`getNowPlaying/setNowPlaying`） |
| `sdk.cache` / `sdk.librarySnapshots` / `sdk.audioCache` | 原生 SQLite 曲库缓存、歌单快照、账号快照与音频缓存查询 |
| `sdk.shortcuts` / `sdk.window` / `sdk.systemMedia` | 全局快捷键开关、应用级自定义快捷键与防冲突录制（`sdk.shortcuts.app`）、托盘与窗口控制、系统媒体卡片、标题栏缩略图 |
| `sdk.themeSettings` | 主题声明式设置字段的读取、校验、持久化与订阅 |
| `sdk.presentation` / `sdk.artwork` / `sdk.coverColors` | 歌曲文本/封面展示辅助、封面 URL 规范化与封面取色 |
| `sdk.nowPlaying` | NowPlaying 服务状态与订阅（另见下节） |

SDK 的内部入口包括 `_native`、`_transport`、`_libraryCache` 和 `_lyricSession`。
所有公开对象都冻结（`sdk.apiContractVersion === "1.0"`），异步方法的参数校验失败会以 `TypeError/RangeError` 或带
`code` 的 `NiceNCMError` 拒绝。

### 歌曲评论

- 写入接口为 `sdk.comments.send(songId, content)`、`sdk.comments.reply(songId, commentId, content)` 和 `sdk.comments.remove(songId, commentId)`。
- SDK 提供 `sdk.comments.getHot(songId)`、`getLatest(songId)`、`getReplies(songId, commentId)` 和 `setLiked(songId, commentId, liked)`。列表结果含 `items`、`total` 和 `next`，将非空的 `next` 作为原方法最后一个参数继续加载。

### 队列与续播

内置播放器在编辑队列时替换不可变数组。两个主题通过 `src/ui/queue.js` 共用虚拟滚动和搜索，筛选结果保留原始索引。点播队列中的曲目只传歌曲，避免重建队列、丢失动态续接或改变随机顺序。

`nicencm_player_session_v1` 保留旧版按账号保存的完整记录。曲目或进度变化时，内置存储只写 `progress:<账号>` 行。完整记录带有 `queueKey`，读取时只合并同一账号、相同标记且曲目存在的进度。队列、来源或播放模式变化时会重写完整记录并更换标记。旧版程序可读完整记录，但不会读取额外的进度行。自定义存储仍收到完整记录。

随机队列的可选字段 `canonicalOrder` 按原始顺序列出当前队列中的索引。旧记录没有该字段或索引无效时，保留当时可见的歌曲顺序。原生缓存查询与音频加载并行，迟到的结果只可更新同一次加载的缓存信息。

### 播放历史

登录后播放在线非试听歌曲时，NiceNCM 通过桌面客户端的 `app.statisV2` 向原生队列提交
`_plv`（开始播放）和 `_pld`（结束播放）事件。独立主题会初始化客户端统计服务并关联已验证的账号。
播放历史模块不读取 Cookie，也不另发网页播放记录。

结束或切歌时优先使用 `audioplayer.getPlayedTime` 返回的实际收听秒数和音频播放秒数。
句柄失效时使用结束通知中的时长或本次播放的累计计时，暂停和缓冲期间停止计时，拖动进度不增加时长。
每个播放句柄只结算一次。客户端负责上传，统计结果和更新时间以网易云为准。
上报默认开启，可通过 SDK 关闭，不影响本机听歌报告。

```js
sdk.settings.setPlayback({ reportPlayback: false });
```

### 兼容说明

- SDK 支持 `level` 参数、`sdk.nowPlaying` 接口和 `reportPlayback` 开关。
- 本地音乐的系统封面仍可能缺失。SMTC 时间线使用 NiceNCM 自己的 WinRT 实现。
- 歌词解析和 TTML 数据源会请求 AMLL 的公开接口/GitHub 原始文件作为优先来源；不可用时
  回退到网易云歌词接口。

## Windows 系统媒体控制

原版、Spotify 与 Apple Music 三种界面均自动启用。无需开启 NowPlaying 网页 API 或文件输出。系统支持拖动进度的媒体面板
可以反向跳转。原版仍由网易云处理播放和队列，自定义主题使用 SDK 播放会话。

- `native/smtc.cpp` 在专用线程维护一个无音源的 Windows 媒体会话，音频一直由网易云播放。
  `src/sdk/smtc.js` 通过随机分配的本机回环桥接端口和进程令牌传输状态及按键，不受外部 9863 端口占用影响。
- 时间线以毫秒传输。播放时由 Windows 推进时钟，进度事件每约两秒校准一次，
  偏差达到 300 毫秒、跳转或播放状态变化时立即更新。切换页面和歌曲时丢弃旧命令。
- `src/sdk/original-media.js` 保留原版的事件处理器。原版首次启动仍暂停时，先按播放条估算
  位置和时长，有同曲缓存时优先复用。音频加载后以原生回调为准。未加载音频时的系统跳转
  会等到播放开始再交给音频引擎。

在 Windows PowerShell 5.1 中运行 `powershell.exe -NoProfile -File tools/check-smtc.ps1` 可只读检查
网易云的系统会话。运行 `node tools/build.mjs --check-smtc` 可构建并使用独立模拟曲目验证
系统读回、跳转和播放事件。测试只对自己的模拟会话下发命令。

## NowPlaying 服务

从「控制中心 → 主题界面」中当前使用主题卡片的「主题设置 → NowPlaying」可分别开关网页 API 与文件输出，**默认均关闭**。
开启网页 API 后服务仅监听 `127.0.0.1:<端口>`（默认 `9863`，可在设置中改为 `1024–65535` 任意端口）；关闭网页 API 后释放外部监听端口并断开
已有 WebSocket，关闭文件输出会删除生成的输出文件。

- **网页 API**
  - 本地歌曲的 `track.id` 使用临时标识，切换文件或重启后可能变化。`cover` 和 `url` 留空，避免传出本地路径。
  - 单次发布上限为 512 KiB。超过上限时依次省略逐字歌词、翻译、普通歌词，优先保留歌曲信息和进度。
  - `GET /api/query`：`{ player, track }`
  - `GET /api/query/player`、`/api/query/track`、`/api/query/progress`、`/api/lyric`
  - `GET /api/query/hasSong`、`/api/query/isConnected`
  - `GET /api/ws/lyric`（WebSocket）：连接时先发送 `Track`、`Lyric`、`PlayerPauseState`、
    `PlayerProgress` 四条事件，之后随播放/暂停/进度/歌词变化推送。消息为
    `{ "event": "...", "data": { ... } }`；`Track.duration` 与 `PlayerProgress.progress`
    单位为毫秒，`Lyric.data` 为 `{ hasLyric, lrc }`。
- **直播软件文件输出**：默认在 `<安装目录>/NiceNCM/Outputs/`，若无写权限则回退到
  `%LOCALAPPDATA%/NetEase/CloudMusic/NiceNCM/Outputs/`：
  - `title.txt`、`author.txt`、`custom.txt`、`cover.jpg`
  - `custom.txt` 默认模板为 `{author} - {title}`，可在
    `<对应根目录>/Settings/settings-output.json` 的 `template` 中修改；支持 `author`、
    `firstAuthor`、`title`、`album`、`duration`、`durationHuman` 变量。
  - 写入使用临时文件 + 替换，封面来自当前歌曲封面 URL。界面会显示实际输出目录。

`GET /nicencm/status` 返回服务开关状态（携带进程令牌时附带本机输出目录）。`NICENCM_LOG` 设置后，`/nicencm/log` 和
启动诊断会把错误栈追加到该日志文件（未设置时不写日志）。

内部接口（`/nicencm/configure`、`/nicencm/publish`、`/nicencm/log`、`/nicencm/plugins`、
`/nicencm/smtc`、`/nicencm/smtc/poll`、`/nicencm/simplify-chinese`、`/nicencm/window-corners`、`/nicencm/fullscreen-frame`、
`/nicencm/check-update`、`/nicencm/check-update/manual`、`/nicencm/update-notes`、
`/nicencm/open-release`、`/nicencm/download-installer`）均需要注入运行时自带的
每进程随机令牌（`X-NiceNCM-Token`，每次启动重新生成），普通网页无法替用户开启服务或伪造
播放信息。`/api/*` 只在用户明确开启网页 API 后才提供数据。

## 目录结构

```text
native/
  dllmain.cpp          进程识别、代理初始化、Hook 与 NowPlaying 启动
  proxy.cpp/.h         System32\msimg32.dll 加载与 5 个导出函数转发
  msimg32.def          DLL 导出表定义
  cef_hooks.cpp/.h     CEF 浏览器创建 / on_load_start Hook 与运行时注入
  now_playing.cpp/.h   随机端口内部鉴权桥接与独立可配置端口的 NowPlaying 路由编排
  now_playing_http.h   NowPlaying 内部 HTTP 解析、响应与 WebSocket 订阅推送层
  now_playing_files.h  NowPlaying 内部目录解析、直播模板文件输出与封面下载队列
  desktop_lyrics.cpp/.h        原生透明置顶桌面歌词窗口、Direct2D 渲染与跨线程桥接
  desktop_lyrics_model.cpp/.h  桌面歌词逐字时间解析、动效物理曲线与色彩工具
  desktop_lyrics_render.h      桌面歌词 DIB 绘制表面与阴影/工具栏图标绘制辅助
  chinese_text.h       基于 Win32 LCMapStringEx 的 UTF-8 繁转简工具
  smtc.cpp/.h          Windows SMTC（WinRT）原生媒体会话
  plugins.cpp/.h       本地插件目录扫描、包导入/卸载、插件数据文件读写与原生白名单接口
  update_check.cpp/.h  GitHub Release 检查、Atom 回退与系统浏览器打开
  window_frame.cpp/.h  窗口圆角、DPI 与全屏边界控制
  json_fields.h        轻量 JSON 字段提取工具
  log.cpp/.h           可选 NICENCM_LOG 诊断日志
src/
  runtime.js           注入引导、诊断与启动
  framework.js         插件框架
  local-plugins.js     本地插件/压缩包解析、热重载与权限接口
  sdk/                 音乐 SDK（api、player、playback、lyrics、cloud-lyrics、library、cache、smtc、...）
  ui/                  多主题接管前端、控制中心、迷你播放器、托盘菜单与本地文件接管
themes/
  Spotify/             Spotify 主题入口、样式、听歌报告、歌词、队列、浏览、曲库、菜单与评论模块
  AppleMusic/          Apple Music 主题入口、共享模板、视图渲染、弹窗菜单、沉浸歌词页、听歌报告与样式
  YouTubeMusic/        YouTube Music 主题入口、可折叠导航、快速精选/探索/媒体库视图、上滑三标签播放页与 Recap 报告
plugins/NiceNCM/       共用顶栏按钮、状态面板与控制中心入口
.github/workflows/     Windows x64 自动构建测试（CI）、每日预发布（Nightly）与 Tag 草稿发布（Release）工作流
docs/                  开发指南、验收清单与项目截图
installer/             Windows WPF 安装器源码（C# / XAML / manifest / 构建脚本）
third_party/           CEF 91 头文件、MinHook 1.3.4、AMLL TTML、fflate
tools/                 JS/DLL 构建脚本（build-js.mjs、build.mjs）与诊断工具
test/                  Node 自动化测试（*.test.mjs）
  browser/             浏览器交互测试页面
  helpers/             模拟页面、SDK 与网络环境
  native/              Windows C++ 测试
build/
  msimg32.dll          构建出的 x64 代理 DLL
  NiceNCM-Installer.exe  内嵌 DLL 的安装包
  runtime.js/.inc      实际注入的完整可读 JS 与其 C++ 字节数组
```

## 构建

环境：Windows x64、64 位 PowerShell、Visual Studio/Build Tools 的 MSVC x64 工具、
支持 C++20 的编译器、带 C++/WinRT 头文件的 Windows SDK、Node.js（本机 26，无需 `npm install`）。

```powershell
.\build.ps1
npm test
```

`build.ps1` 先生成 `build/runtime.js` 与 `build/runtime.inc`，再编译 MinHook、原生模块并
链接 `build/msimg32.dll`，最后用 Windows 自带的 .NET Framework 4.x C# 编译器生成
`build/NiceNCM-Installer.exe`。如已有 DLL，可单独执行 `.\installer\build.ps1` 重新打包。
脚本会自动定位 VS/SDK，并把编译、链接日志写到 `build/logs/`；
退出码非 0 时不会保留半成品。

`npm test` 自动运行 `test/` 下的 `*.test.mjs`。运行 `npm run test:native` 可重新构建 DLL 并执行原生测试。
测试覆盖范围、浏览器页面和客户端验收步骤见[测试与验收指南](verification.md)。

## 调试

```powershell
$env:NICENCM_LOG = 'D:\Temp\nicencm.log'
node --check .\build\runtime.js
```

日志记录 Hook 安装、注入、NowPlaying 监听与页面启动错误；未设置 `NICENCM_LOG` 时不会
写日志。NowPlaying 是否开启不影响客户端正常使用；端口的占用/写目录失败只会记录日志。
