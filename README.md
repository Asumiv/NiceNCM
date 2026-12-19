# NiceNCM

NiceNCM 是面向 Windows x64 网易云音乐桌面版（已验证 3.1.44.205670 / CEF 91）的独立插件实现。
当前版本 0.4.1 在 `msimg32.dll` 代理和 CEF Hook 之上，提供：

- **完整的音乐 SDK（兼容参考 SDK 17 的公开接口）**：账号、歌曲、歌词、歌单、推荐、
  本地音乐、音频缓存、播放器会话、持久化、全局快捷键、封面取色、系统媒体控制；
- **接管整个网易云前端**：在设置面板中切换到 **Spotify 界面**，重启后保留接管模式，
  也可以通过插件面板或快捷键返回原版；
- **迁入的 Spotify 主题**：`themes/Spotify/` 从参考包完整移入并改为 NiceNCM 品牌，
  不再依赖 EnhanceNCM 的 SDK 文件名或 V8 全局名称；
- **Windows 系统媒体控制（SMTC）** 在原版和 Spotify 界面同步歌曲信息、播放状态和时间线，接收系统播放、暂停、切歌与跳转请求。
- **NowPlaying 服务**：在本机回环地址上提供 HTTP API、WebSocket 实时事件，以及
  OBS 可读取的标题/歌手/封面/自定义模板文件。

界面、主题和播放器都运行在客户端注入的 JavaScript 运行时里。运行时不依赖 Node.js，
不需要 BetterNCM，也不会开启远程调试端口。

![NiceNCM 在网易云音乐 3.1.44.205670 中接管后的 Spotify 界面](docs/spotify-takeover.png)

![界面设置与 NowPlaying 服务开关](docs/spotify-nowplaying-settings.png)

## 工作方式

1. **代理加载**：`cloudmusic.dll` 静态导入 `MSIMG32.dll`。放在 `cloudmusic.exe` 同目录的
   `msimg32.dll` 先加载并转发系统 `System32\msimg32.dll` 的 5 个导出函数，再在浏览器进程
   安装 Hook（渲染/GPU 子进程只做透明转发）。
2. **CEF Hook**：包装浏览器创建路径与 `cef_load_handler_t::on_load_start`，在主框架加载
   `orpheus://orpheus/pub/app.html` 时注入内嵌运行时。
3. **音乐 SDK 启动**：运行时依次装载 `src/sdk/*.js` 的账号、歌词、播放、缓存等模块，
   暴露 `window.NiceNCM.sdk`（`sdkVersion = 17`）。
4. **前端接管**：原版模式下照常启动原界面并捕获一次客户端 `storage.init` 的存储配置
   （下载目录、缓存目录、容量，像参考实现一样不读取账号凭据）。点击 Spotify 切换后写入
   模式标记并重载；下次启动时，NiceNCM 等原文档提交完成后把文档替换为空白宿主，挂载
   `themes/Spotify/theme.js` 注册的整个 Spotify 界面。如果接管超时、启动中断或缺少
   存储配置，会自动恢复原版并显示原因。
5. **NowPlaying**：浏览器进程内的 `native/now_playing.cpp` 在 `127.0.0.1:9863` 启动
   仅限本机的服务，接收 SDK 的播放状态并对外提供查询/直播文件输出。

和参考包的差异：参考 DLL 通过自有 V8 扩展直接暴露
`publishNowPlaying/configureNowPlayingService/...`；NiceNCM 的 DLL 不修改 V8，
改由 `src/sdk/now-playing-transport.js` 通过本机回环 HTTP 连接自己的服务。

## 进入与退出 Spotify 界面

1. 原版网易云完全启动后，点击顶栏的 **声波按钮**（NiceNCM 设置图标左侧）。
2. 点击「**切换到 Spotify 界面**」。首次切换要求本次原版启动已经捕获过存储配置；
   如果按钮提示尚未取得配置，稍等几秒后再次点击即可。
3. 界面重载后，左上角显示 **NiceNCM**，主页为 Spotify 风格。重启客户端时会保持接管。
4. 点击右上角的声波按钮，选择「切换到原版界面」或按 `Ctrl+Shift+O`，顶栏会显示切换进度。
   切换时先尝试保存队列和进度，再确认停止播放。若存储写入或播放历史上报过慢，切换会继续，
   最新进度或本次上报可能未保存。若无法确认停止播放，会留在主题中并提示重试。已经收到结束通知的歌曲无需重复停止。页面重载报错或未响应时会尝试一次备用跳转。

接管失败时（例如 15 秒启动超时或异常）页面会自动回到原版，并在插件面板的切换按钮下方
显示错误。成功启动后会清除「启动中断」保护标记，因此之后的普通重启不会误回退。

两个界面共用插件面板，可设置面板主题（跟随/浅色/深色）和顶栏图标高亮，支持恢复默认。
状态页显示客户端版本，点击面板外部即可收起。

## Spotify 播放页、音乐库与外观

- 点击顶栏齿轮，可切换深色、浅色或跟随系统，调整强调色、字体、侧栏宽度、面板圆角和主页色彩。主页支持隐藏快捷播放及各歌单模块，也可以将自己的歌单排在推荐之前。
- 点击底栏封面进入歌词页。宽窗口并排显示封面和歌词，小窗口采用单栏。可分别切换翻译和罗马音。有逐字时间信息时会高亮当前进度，其他歌曲沿用逐行或纯文本显示。可在设置里关闭动态背景或调整其不透明度。
- 在侧栏置顶已加载的歌单，或按名称、歌曲数排序。在歌手和专辑详情页选择「添加快捷入口」，即可从侧栏再次打开。快捷入口仅保存在本机，与云端关注和收藏独立。
- 在主页或全站搜索页聚焦空搜索框，查看热门搜索和最近十条搜索记录。热搜加载失败时仍可使用本机记录。点击「清空」可删除当前账号的搜索记录。未登录时使用访客记录。
- 侧栏「听歌报告」支持自然周（周一至周日）、月报和年报。总览显示每日时长折线图、24 小时分布、日历和排行。点击月份进入月报，点击日期查看当天的时段和排行。点「导出海报」预览并保存 1080 × 1350 PNG，内容包括歌名和歌手。
- 「单曲统计」按所选周期计算播放次数和时长，首次记录取本机该账号的历史。暂停、缓冲恢复不重复计次，跨午夜的时长按日期拆分，次数归开始日。旧版历史保留时长，缺失的次数、时段和具体时间不会补算。
- 「成就与回忆」显示最长连续听歌天数、总时长、当前喜欢的歌曲数、最早记录和去年同日常听歌曲。只统计 Spotify 界面，合唱歌曲的每位歌手都计入整首播放时长。
- 听歌统计默认开启，仅保存在本机。可在齿轮设置里的「音乐库与主页」暂停记录，或在报告底部「清空报告」删除当前账号所有月份的统计。此操作不影响最近播放和网易云账号的云端历史。
- 侧栏「最近播放」按本机账号记录在 Spotify 界面成功播放的最近 100 首歌曲，重复播放会移到最前面。可搜索、重播或确认后清空，不影响当前队列和网易云账号的云端历史。访客记录单独保存。
- 在线搜索的「歌单」标签支持自动翻页。点击结果查看曲目，再点击「播放全部」或选择单曲开始播放，后退可回到搜索结果。
- 在待播清单中拖动歌曲可调整顺序，面板显示前 100 首。手动排序会取消先前指定的「下一首播放」优先项。随机模式下的调整只影响当前随机队列，关闭随机后恢复顺序队列。

## 我的音乐网盘

在 Spotify 界面的「资料库 → 我的音乐网盘」查看当前网易云账号的歌曲数量和已用容量。首次读取 100 首，滚动到底部或点击「加载更多歌曲」继续。登录或上传新歌后，点击「播放全部」左侧的刷新按钮。

搜索支持歌名、歌手、专辑和文件名，可用空格组合关键词。搜索或按上传时间、歌名、文件大小、码率排序时会继续读取剩余页面。默认顺序播放到队尾会自动续页，筛选后的「播放全部」仅播放匹配结果。右键歌曲可选「下一首播放」。文件信息来自网盘记录，实际播放音质由网易云返回的音源决定。

当前版本只读取网盘，不提供上传、删除或修改文件的操作。

## 歌曲评论

- 播放栏和歌词页的气泡按钮打开当前在线歌曲的评论，切歌时自动跟随。右键歌曲或待播清单里的曲目，选择「查看评论」会固定到选中歌曲。点击图钉可以切换跟随状态。
- 面板支持热门、最新两种排序。点击「加载更多评论」翻页，点击回复数展开或收起楼中楼。回复也能单独翻页。拖动面板左边缘调整宽度，按 Esc 关闭。打开待播清单会收起评论。
- 登录后可以点赞或取消点赞主评论和楼中楼回复，失败时恢复原状态。本地文件没有在线评论。
- 登录后可以在面板底部发表评论，或点主评论、楼中楼的「回复」指定对象。Enter 换行，点击按钮发送。只有本人评论显示「删除」，确认后才会删除。发送失败时保留当前输入，关闭面板会丢弃未发送的文字。
- 当前会话内保留最近 8 首歌曲的评论列表、已展开回复及热门和最新各自的滚动位置。关闭再打开会保留固定歌曲。输入评论或选中回复对象时切歌，面板会自动固定原歌曲。取消图钉可跟随当前歌曲，刷新会重新加载列表，账号切换或客户端重启后清除缓存。
- 写入接口为 `sdk.comments.send(songId, content)`、`sdk.comments.reply(songId, commentId, content)` 和 `sdk.comments.remove(songId, commentId)`。
- SDK 提供 `sdk.comments.getHot(songId)`、`getLatest(songId)`、`getReplies(songId, commentId)` 和 `setLiked(songId, commentId, liked)`。列表结果含 `items`、`total` 和 `next`，将非空的 `next` 作为原方法最后一个参数继续加载。

## 在 Spotify 主题浏览歌手和专辑

- 在主页输入关键词并按回车，用「歌曲」「歌手」「专辑」「歌单」切换搜索结果。详情页的搜索框只筛选当前已载入的歌曲。
- 点击歌曲列表、播放队列、底部播放器或歌词页的歌手名打开主页。合唱歌曲可以分别点击每位歌手。没有在线 ID 的名字保留为文本。
- 歌手概览显示热门歌曲、专辑、相似歌手和简介。「全部歌曲」按热度分页，播放到已载入队列末尾时会自动继续取歌。登录后可关注或取消关注歌手，相似歌手也可能需要登录。
- 点击专辑名、专辑封面卡片或右键歌曲选择「查看专辑」。专辑页可播放整张专辑，也可以点击歌手名返回歌手主页。
- 顶栏的前进和后退按钮支持 `Alt+→` 和 `Alt+←`。当前会话保留近期页面、筛选内容和滚动位置。单纯浏览歌手和专辑不会切歌。

## 音乐 SDK

注入后的页面可以直接使用：

```js
await NiceNCM.start();
const sdk = await NiceNCM.whenReady(); // 等待 native channel 就绪

// 账号、歌曲、歌词与推荐
const me = await sdk.account.getCurrent();
const found = await sdk.songs.search('关键词', { limit: 30, offset: 0 });
const lyrics = await sdk.songs.getLyrics(found.items[0].id, { wordTimed: true });
const daily = await sdk.recommendations.getDailySongs();

// 歌单
const liked = await sdk.playlists.getLiked();
const page = await sdk.playlists.getTracks(liked.id, { limit: 100, offset: 0 });
await sdk.playlists.syncTracks(liked.id, snapshot => {
  console.log('已同步', snapshot.songs.length, '/', snapshot.total);
});
await sdk.playlists.addTrack(createdPlaylistId, songId);
await sdk.songs.like(songId);

// 一次性创建完整的“播放器 + 曲库 + 歌词”会话
const session = sdk.music.createSession({ whenReady: () => NiceNCM.whenReady(), persist: true });
const music = session.view;
await music.initialized;
await music.play(found.items[0], { queue: found.items, source: 'search:关键词' });
await music.player.toggle();
await music.player.seek(42);
await music.setVolume(0.8);
await music.library.setLiked(found.items[0], true);
music.lyrics.setVisible(true);
console.log(music.lyrics.getState());
// 页面退出或切换主题前：
await session.dispose();
```

主要接口分组：

| 分组 | 能力 |
| --- | --- |
| `sdk.account` | 当前登录账号 |
| `sdk.songs` | 详情、批量、搜索、歌词、喜欢列表/状态、取播放地址（`standard/exhigh/lossless/hires/jyeffect/vivid/jymaster/sky`） |
| `sdk.artists` | 详情及热门歌曲 `get`、分页 `getSongs` / `getAlbums`、相似歌手 `getSimilar`、粉丝与关注状态 `getStats`、关注操作 `setFollowed`、搜索 `search` |
| `sdk.albums` | 专辑信息与曲目 `get`、搜索 `search` |
| `sdk.playlists` | 详情、分页、创建/收藏、喜欢歌单、增删曲目、分片同步与断点缓存、歌单内搜索 |
| `sdk.recommendations` | 每日推荐、推荐歌单、私人雷达、私人漫游、心动模式 |
| `sdk.lyrics` | 歌词会话：逐字/翻译/音译、TTML 优先、当前行、行内进度、可见性、重试 |
| `sdk.localMusic` | 本地路径校验、文件选择/drag-drop/打开方式事件、同目录 LRC、封面、元数据 |
| `sdk.player` / `sdk.playback` | 队列、随机、单曲循环、下一首插入、续接推荐、原生加载/暂停/续播/进度/音量 |
| `sdk.persistence` | 队列、曲目、进度、音量的账号级恢复；默认恢复后暂停 |
| `sdk.settings` | 播放设置（`getPlayback/setPlayback`）与 NowPlaying 开关（`getNowPlaying/setNowPlaying`） |
| `sdk.cache` / `sdk.librarySnapshots` | 原生 SQLite 曲库缓存、歌单快照、账号快照 |
| `sdk.shortcuts` / `sdk.window` / `sdk.systemMedia` | 全局快捷键、托盘与窗口控制、系统媒体卡片、标题栏缩略图 |
| `sdk.themeSettings` | 主题声明式设置字段的读取、校验、持久化与订阅 |
| `sdk.presentation` / `sdk.coverColors` | 歌曲文本/封面展示辅助与封面取色 |
| `sdk.nowPlaying` | NowPlaying 服务状态与订阅（另见下节） |

内部兼容入口（`_native`、`_transport`、`_libraryCache`、`_lyricSession` 等）与参考 SDK 17
保持同名；所有公开对象都冻结，异步方法的参数校验失败会以 `TypeError/RangeError` 或带
`code` 的 `NiceNCMError` 拒绝。

### 播放历史

参考实现会用登录账号上报 `startplay/play` 事件，NiceNCM 也保留该行为：只针对在线、非试听
歌曲，且仅在 `browser.getCookies` 能提供当前客户机会话时发生；不会把 Cookie 复制到页面
存储或日志。可在播放设置中关闭：

```js
sdk.settings.setPlayback({ reportPlayback: false });
```

### 兼容说明

- 参考 SDK 的公开 API 均已保留；NiceNCM 新增 `level` 参数支持、`sdk.nowPlaying` 和
  `reportPlayback` 开关。
- 本地音乐的系统封面仍可能缺失。SMTC 时间线使用 NiceNCM 自己的 WinRT 实现。
- 歌词解析和 TTML 数据源会请求 AMLL 的公开接口/GitHub 原始文件作为优先来源；不可用时
  回退到网易云歌词接口。

## Windows 系统媒体控制

两种界面均自动启用。无需开启 NowPlaying 网页 API 或文件输出。系统支持拖动进度的媒体面板
可以反向跳转。原版仍由网易云处理播放和队列，Spotify 使用 SDK 播放会话。

- `native/smtc.cpp` 在专用线程维护一个无音源的 Windows 媒体会话，音频一直由网易云播放。
  `src/sdk/smtc.js` 通过已有的本机 9863 端口和进程令牌传输状态及按键。若端口被占用，
  NiceNCM 的精确同步不可用。
- 时间线以毫秒传输。播放时由 Windows 推进时钟，进度事件每约两秒校准一次，
  偏差达到 300 毫秒、跳转或播放状态变化时立即更新。切换页面和歌曲时丢弃旧命令。
- `src/sdk/original-media.js` 保留原版的事件处理器。原版首次启动仍暂停时，先按播放条估算
  位置和时长，有同曲缓存时优先复用。音频加载后以原生回调为准。未加载音频时的系统跳转
  会等到播放开始再交给音频引擎。

在 Windows PowerShell 5.1 中运行 `powershell.exe -NoProfile -File tools/check-smtc.ps1` 可只读检查
网易云的系统会话。运行 `node tools/build.mjs --check-smtc` 可构建并使用独立模拟曲目验证
系统读回、跳转和播放事件。测试只对自己的模拟会话下发命令。

## NowPlaying 服务

从 Spotify 界面右上角齿轮打开「界面设置 → NowPlaying 服务」可分别开关两项，**默认均关闭**。
开启后服务仍在 `127.0.0.1:9863`，只接受本机连接；关闭网页 API 后 `/api/*` 返回 403 并断开
已有 WebSocket，关闭文件输出会删除生成的输出文件。

- **网页 API**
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

`GET /nicencm/status` 返回服务开关与输出目录。`NICENCM_LOG` 设置后，`/nicencm/log` 和
启动诊断会把错误栈追加到该日志文件（未设置时不写日志）。

内部接口 `/nicencm/configure`、`/nicencm/publish`、`/nicencm/log` 需要注入运行时自带的
每进程随机令牌（`X-NiceNCM-Token`，每次启动重新生成），普通网页无法替用户开启服务或伪造
播放信息。`/api/*` 只在用户明确开启网页 API 后才提供数据。

## 目录结构

```text
native/
  dllmain.cpp          进程识别、代理初始化、Hook 与 NowPlaying 启动
  proxy.cpp/.h         System32\msimg32.dll 加载与 5 个导出函数转发
  cef_hooks.cpp/.h     CEF 浏览器创建 / on_load_start Hook 与运行时注入
  now_playing.cpp/.h   仅回环 HTTP/WebSocket 服务、文件输出、封面下载
  log.cpp/.h           可选 NICENCM_LOG
src/
  runtime.js           注入引导、诊断与启动
  framework.js         插件框架
  sdk/                 音乐 SDK（api、player、playback、lyrics、library、cache、...）
  ui/                  Spotify 接管前端设置、本地文件、托盘菜单
  themes/...           由工具打包，不单独存放
themes/Spotify/        迁入的 Spotify 主题与设置字段
plugins/NiceNCM/       共用顶栏按钮、状态面板、切换入口
third_party/           CEF 91 头文件、MinHook、AMLL TTML
tools/build-js.mjs     打包框架、SDK、UI、主题、插件
tools/build.mjs        查找 MSVC/SDK，编译并链接 DLL
test/                  Node 测试（框架、运行时、SDK、原生 PE）
test-utils/            页面模拟与 SDK 假 native/网络环境
build/
  msimg32.dll          构建出的 x64 代理 DLL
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

测试范围：

- `test/framework.test.mjs`：DOM 就绪、插件顺序、失败隔离、重试、页面过滤、事件；
- `test/runtime.test.mjs`：清单加载、目录穿越/重复校验、目标页过滤、产物一致性；
- `test/sdk.test.mjs`：SDK 接口表面、账号/搜索/歌单/推荐网络、歌词/逐字、播放/暂停/进度/
  音量/收藏/自动切歌、NowPlaying HTTP 推送、播放历史上报、界面切换保护、主题设置；
- `test/native.test.mjs`：x64 PE 导出表/序号、内嵌运行时及 NowPlaying 标记。

另可在浏览器打开 `test/spotify.html`，用模拟数据检查歌手和专辑互跳、搜索、关注、分页、队列及歌词入口。
运行后查看 `output` 元素的 `PASS` 或错误信息。这项测试不访问真实账号。

## 安装与卸载

1. 请先保存需要保留的播放进度。安装、更新和卸载时，安装器会先尝试正常关闭所选目录中的网易云音乐。若 4 秒后仍在运行，会询问是否强制结束。选择「否」将停止操作，保留原文件。
2. 双击 `build/NiceNCM-Installer.exe`，核对自动识别的目录后点击「安装」。也可点击「浏览」选择
   `cloudmusic.exe`。安装器将直接替换已有的同名 DLL。如需保留其他插件，请提前自行复制原文件。
   若提示没有写入权限，可右键以管理员身份运行。手动安装时请先备份，再把 `build/msimg32.dll` 复制到客户端目录。
   **不要**替换 `C:\Windows\System32\msimg32.dll`。
3. 安装成功后会自动启动网易云音乐。原版顶栏出现声波按钮后，按上面的步骤切换到 Spotify 界面。

安装器根据内嵌版本和文件内容显示「安装」「更新」「重装」或「回退版本」。卸载前先返回原版，再点击「卸载」。安装器只删除识别为 NiceNCM 的 DLL，保留设置和已有备份文件。

注意事项：

- 本项目固定针对 CEF 91 C API 布局与 3.1.44.205670 的桌面命令；其他客户端版本可能变化。
- 客户端 3.1.44.205670 的 `CheckThirdPluginHook` 会检测安装目录的 `msimg32.dll` 并记录
  「Exist Third party plugin files!」遥测；该版本不会因此阻止加载。
- 注入 DLL 与客户端同权限运行，请只使用自己构建并信任的产物。NowPlaying 只监听
  `127.0.0.1`，但任何本机进程都能读取其开启后的 API/输出文件。
- 许可证与参考实现说明见 [THIRD_PARTY.md](THIRD_PARTY.md)。参考包只作为实现参考，本仓库
  不附带或依赖其 `msimg32.dll`。

## 调试

```powershell
$env:NICENCM_LOG = 'D:\Temp\nicencm.log'
node --check .\build\runtime.js
```

日志记录 Hook 安装、注入、NowPlaying 监听与页面启动错误；未设置 `NICENCM_LOG` 时不会
写日志。NowPlaying 是否开启不影响客户端正常使用；端口的占用/写目录失败只会记录日志。
