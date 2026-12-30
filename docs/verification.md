# NiceNCM 1.3.0 交付验证

目标客户端：网易云音乐 `3.1.44.205670`（CEF 91，Windows x64）

## 自动化测试

### JavaScript / SDK / 运行时测试

```powershell
npm run build:js
npm test
```

覆盖 15 个测试套件。

- `test/batch1-features.test.mjs` 覆盖睡眠定时、歌词校时与来源选择、配置及听歌报告备份。
- `test/batch3-library.test.mjs` 覆盖关注歌手、收藏专辑、榜单、歌单操作和网盘删除。
- `test/youtube-theme.test.mjs` 覆盖 YouTube Music 主题的界面与交互。
- `test/framework.test.mjs`：DOM 就绪顺序、插件失败隔离与重试、停用开关与生命周期事件；
- `test/runtime.test.mjs`：插件清单校验、本地插件加载/隔离、目标页过滤与 `build/runtime.js` 一致性；
- `test/plugin-api.test.mjs`：压缩包内存解压热重载、目录穿越拒绝、插件包导入/卸载、`min_nicencm_version` 版本校验、第三方主题注册/自动注销、自定义 CSS、权限校验、文件读写与目录监听、诊断历史上限/合并/清空，以及清单和主题 SDK 不兼容时的明确提示；
- `test/plugin-market.test.mjs`：市场缓存与离线浏览、官方索引来源、安装与更新、摘要冲突和回滚；
- `test/daily-plus.test.mjs`：每日推荐快照、换批去重和慢来源降级；
- `test/player-session.test.mjs` 使用 Node.js 内置 SQLite 在内存中检查万首队列、进度写入量、保存重试、账号隔离、旧版记录和随机顺序恢复。
- `test/sdk.test.mjs`：SDK v1.0 公开契约（含只读 `sdk.listening` 与 `sdk.recentTracks`）、加密接口、歌单新建/删除/收藏闭环、歌词与逐字解析、播放会话状态机、SMTC、动态内部桥接端口与可配置 NowPlaying 端口、自定义快捷键录制与防冲突、托盘菜单、迷你播放器、窗口圆角/8 向缩放、可交互听歌报告、评论、音乐网盘、Apple Music 听歌报告与外观细项设置及 Spotify 主题同步；
- `test/lyrics-fallback.test.mjs`：原版在线/网盘缺失歌词与主题歌词的 LRCLIB 补全、404 负缓存与 429 退避；
- `test/update-check.test.mjs`：GitHub Release API、SemVer 比较、Atom 回退、限流冷却与安全打开链接；
- `test/now-playing.test.mjs` 覆盖断线重试、最新状态补发、歌词降级和关闭服务后的迟到响应。
- `test/listen-together.test.mjs`：邀请链接解析、独立窗口、实时同步队列和播控、出站上报及防回环；
- `test/native.test.mjs`：`msimg32.dll` 导出名与序号与系统 DLL 完全一致。

### 官方插件示例

主仓库的 `npm test` 使用内存中的测试插件，无需下载示例。要验证[官方示例](https://github.com/Asumiv/NiceNCM-Plugins/tree/main/examples)中的四个 ZIP 与源码一致，并测试导入、加载、卸载和主题注销，请将两个仓库放在同一父目录下。在 NiceNCM 根目录运行以下命令。

```powershell
if (!(Test-Path ..\NiceNCM-Plugins)) { git clone https://github.com/Asumiv/NiceNCM-Plugins.git ..\NiceNCM-Plugins }
node --test ..\NiceNCM-Plugins\examples\test.mjs
$env:NICENCM_EXAMPLES_DIR = (Resolve-Path ..\NiceNCM-Plugins\examples).Path
try { node --test test/plugin-api.test.mjs } finally { Remove-Item Env:NICENCM_EXAMPLES_DIR }
```

### Windows 原生 C++ 测试与安装器构建

```powershell
.\build.ps1 --check-now-playing --check-plugins --check-updates --check-window-frame --check-chinese-text --check-desktop-lyrics
```

- 以 `/W3` 零警告编译 MinHook 1.3.4、以 `/W4 /WX` 严格零警告编译 `native/*.cpp` 并链接 `build/msimg32.dll`；
- 运行 `test/native/now-playing-native.cpp`、`test/native/plugins-native.cpp`、`test/native/update-check-native.cpp`、`test/native/window-frame-native.cpp`、`test/native/chinese-text-native.cpp`、`test/native/desktop-lyrics-native.cpp` 原生固件测试（可选加 `--check-smtc` 验证 `test/native/smtc.cpp`）；
- 编译并校验 `build/NiceNCM-Installer.exe`（支持 `-OutputName NiceNCM-v1.3.0-Installer.exe`）。

### 安全模式恢复入口

在 Windows PowerShell 中运行以下命令。测试在临时目录模拟两份客户端，触发实际安装器的 WPF 安全模式按钮，并以独立进程执行与客户端相同的启动判断；不安装或运行真实网易云音乐。

```powershell
.\build.ps1 --check-safe-mode
powershell.exe -NoProfile -STA -File .\test\safe-mode.ps1
powershell.exe -NoProfile -STA -File .\test\installer.ps1
```

验证开关跨启动保留、仅影响指定安装、正常模式可恢复，以及设置、插件文件和已安装 DLL 均未变化；冲突文件与非空标记目录不会被删除。真机验收需完全退出客户端再重开，确认安全模式下显示原版、没有 NiceNCM 控制中心，恢复后原配置仍在。

安装器文件测试使用临时目录和自建模拟进程，覆盖首次安装、同名文件备份、更新、卸载、还原、备份冲突及等待 4 秒后自动强制关闭。测试还会检查其他目录的模拟进程是否仍在运行。测试不会启动实际客户端。

## 浏览器交互测试

Windows 上可用 Microsoft Edge 一次运行整套测试。每个场景使用独立临时配置，测试页面只访问本机回环服务。非默认安装路径可通过 `EDGE_PATH` 指定。传入名称片段可仅运行相关场景。

```powershell
npm run test:browser
npm run test:browser -- queue-search apple-playback together
```

用浏览器打开 [test/browser](../test/browser/) 中的页面。页面使用模拟数据，无需登录真实账号。

| 页面 | 检查内容 |
| --- | --- |
| [spotify.html](../test/browser/spotify.html) | 主题、搜索、歌手与专辑跳转、队列和歌词 |
| [Spotify 待播清单](../test/browser/spotify.html#queue-search) / [Apple Music 待播清单](../test/browser/spotify.html#apple-queue-search) | 5000 首歌曲下的搜索、中文输入、键盘选歌、定位、拖动、队列替换、节点复用和账号切换。自动测试另含 640 × 560 浅色窗口。 |
| [Apple Music 播放栏](../test/browser/spotify.html#apple-playback) | 播放、加载、静音、取消拖动、切歌、错误提示和同一秒内的重复渲染 |
| [一起听小窗](../test/browser/together.html) | 通过模拟消息检查 300 首队列的滚动位置、焦点、进度、缓冲、切歌和简洁模式 |
| [Apple Music 液态歌词背景](../test/browser/spotify.html#apple-liquid) | 使用合成封面检查背景铺满歌词舞台；内部画布长边不超过 144 像素，侧栏纹理不重复显示。单测另覆盖暂停、缓冲、隐藏、减少动态与退出舞台时停止绘制。 |
| [Apple Music 艺人主页](../test/browser/spotify.html#apple-artist) | 热门歌曲、简介、关注、全部歌曲与专辑分页、合唱艺人、播放栏与歌词页跳转 |
| [Apple Music 评论](../test/browser/spotify.html#apple-comments) | 热门和最新、楼中楼、点赞、回复、删除、切歌固定、队列与歌词页切换，使用模拟账号 |
| [听歌识曲 · Apple Music](../test/browser/center.html#apple-recognition) / [Spotify](../test/browser/center.html#spotify-recognition) | 以模拟原生事件验证声波面板入口、取消、旧任务回调、空结果、歌曲去重、点击播放和关闭清理。不会实际采集声音。 |
| [Apple Music 主页](../test/browser/spotify.html#apple-home) | 检查横幅与推荐网格、个人歌单排序、隐藏模块和新发现独立展示。 |
| [Apple Music 资料库操作](../test/browser/spotify.html#apple-library-tools) / [浅色](../test/browser/spotify.html#apple-library-tools-light) | 搜索建议与历史、列表筛选、最近播放清空确认、暂停后主页无续播卡片、网盘跨页查找与排序、分类歌单、快捷入口及账号切换。窄窗口测试紧凑搜索与网盘筛选。 |
| [Apple Music 主题切换](../test/browser/spotify.html#apple) | 从控制中心切换到内置主题，再重新打开并选择动态注册的 Minimal Studio，检查面板关闭和切换目标 |
| [Spotify 歌词分享](../test/browser/spotify.html#lyric-card) / [Apple Music 歌词分享](../test/browser/spotify.html#apple-lyric-card) | 多选、三种比例、透明背景、切歌后保留选句、模拟导出请求和内容过长提示 |
| [center.html](../test/browser/center.html) | 控制中心 |
| [插件市场](../test/browser/center.html#market) / [浅色](../test/browser/center.html#market-light) | 模拟索引，检查搜索、分类、文本转义、安装确认和返回后筛选状态 |
| [主题模式插件诊断](../test/browser/center.html#diagnostics) / [原版模式插件诊断](../test/browser/center.html#original-diagnostics) | 加载失败记录、当前版本、实时纯文本渲染、重试成功仍保留日志、清空不改变插件状态、未声明最低版本提示 |
| [panel.html](../test/browser/panel.html) | 插件面板与更新检查 |
| [mini-player.html](../test/browser/mini-player.html) | 迷你播放器 |
| [tray.html](../test/browser/tray.html) | 托盘菜单 |

## 实际客户端验收要点

1. **主题切换、歌单管理与快捷键**：在原版、Spotify、Apple Music 及第三方插件主题（含 [ThemeDemo](https://github.com/Asumiv/NiceNCM-Plugins/tree/main/examples/ThemeDemo)）之间来回切换，验证队列/进度持久化、原版音频停止、窗口圆角恢复、双主题新建/删除/收藏歌单、双主题可交互听歌报告（点击直达播放与歌手页）、控制中心「快捷键」自定义防冲突录制，以及自定义 CSS 实时注入。
2. **播放与歌词**：在 Spotify 和 Apple Music 主题中分别点歌、切歌和续播，验证在线音质按 Hi-Res → 无损 → 极高 → 标准回退。若服务端提前返回较低音质的完整音源，仅尝试尚未请求的更高档位。检查逐字歌词、翻译/音译切换、全屏歌词自动隐藏播放栏与退出全屏还原署名、以及 LRCLIB 缺失歌词补全。
3. **迷你播放器与托盘**：验证 `Ctrl + Shift + M`、标准/极简模式切换、浅色/深色与强调色同步、最小化到托盘与托盘右键菜单操作。
4. **SMTC 与双端口 NowPlaying**：验证 Windows 系统媒体卡片切歌/跳转（即使外部 9863 端口被占用也不受影响）、NowPlaying 自定义端口监听、`/api/query` 与 WebSocket 事件、以及 OBS 文件输出（`title.txt` / `author.txt` / `custom.txt` / `cover.jpg`）。
5. **本地插件与生态**：参考 [插件自检示例](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/examples/ApiDemo/README.md) 验证拖拽/选择插件包一键导入、二次确认卸载、扫描、自动重载、权限授权、文件数据读写、第三方主题注册与扩展原生接口调用。使用独立测试插件分别制造清单版本不支持、最低版本过高、主题 API 版本不匹配和 `onLoad` 异常，确认「插件诊断」显示来源、阶段及原因；修复后检查重试历史、重复计数、手动清空以及页面重载后清空。不要覆盖正在使用的插件包。

6. **网易云听歌时长**　记录登录账号在官方客户端显示的听歌时长，完全退出后直接进入自定义主题。分别在 Spotify 和 Apple Music 完整播放在线非试听歌曲，再测试暂停、跳转、切歌和切回原版。待官方统计刷新后对比同一账号、同一统计周期的时长。单独核对本机听歌报告，不能用本机数据或原生接口回调代替云端验收。

最新界面截图见 [README.md](../README.md)。

歌词分享还需在实际客户端检查两个主题的全屏和窗口模式。打开分享窗口后切歌，确认预览保留原歌名。保存 PNG 后核对系统「下载」文件夹中的图片尺寸、颜色与透明背景，并将复制的图片粘贴到支持透明度的图像编辑器中核对效果。
