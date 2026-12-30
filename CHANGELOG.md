# 更新日志

## [v1.3.1](https://github.com/Asumiv/NiceNCM/releases/tag/v1.3.1)

### YouTube Music 主题体验完善

- 完善曲库管理、探索榜单、私人漫游模式切换、批量操作、歌单编辑、网盘曲目删除与播放条悬停时间提示等交互细节。
- 升级播放页专注歌词模式、低分辨率封面氛围背景与「相关内容」异步推荐（展示歌手更多专辑与相似艺人）。
- 优化「Recap 回顾」听歌报告的平滑收听时长曲线、月历热力图对齐与海报导出绘制。
- 修复侧边栏歌单较多时与底部账号栏重叠的问题。

### Apple Music 与工程改进

- Apple Music 主题打开时默认进入「主页」（点击底部播放栏歌名仍可随时打开当前歌曲专辑页）。
- 新增每日定时发布 `Nightly` CI 预发布版本的 GitHub Actions 工作流（滚动更新 `nightly` Pre-release，不影响正式版应用内更新检查）。
- 修复 Windows 无头 Edge 浏览器测试触发微软账号隐式登录与 Windows 安全中心 PIN 弹窗的问题。

### 安装与更新

下载 [NiceNCM-v1.3.1-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.3.1/NiceNCM-v1.3.1-Installer.exe)（Windows x64，适配网易云音乐 `3.1.44.205670`），确认客户端目录后点击「安装」或「更新」。

请提前保存未完成的内容。安装器会先尝试正常关闭网易云音乐，4 秒后仍在运行就会自动强制退出。如果其他插件占用了同名文件 `msimg32.dll`，安装器会先备份并核对，之后可还原原文件。

[查看自 v1.3.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v1.3.0...v1.3.1)

## [v1.3.0](https://github.com/Asumiv/NiceNCM/releases/tag/v1.3.0)

### 新增 YouTube Music 主题

在「控制中心 → 主题界面」选择 YouTube Music，即可用网易云账号和歌单体验新界面。点击播放栏封面，切换待播清单、歌词和相关内容。还可以在「Recap 回顾」中查看听歌报告并导出海报。

### 睡眠定时、歌词与音乐库

- 睡眠定时可选择倒计时结束后暂停，或播完当前歌曲再暂停。
- 歌词支持手动切换来源，每首歌可单独记住校时设置。桌面歌词可调整字体、描边和阴影。
- 在「控制中心 → 偏好设置」按需备份和恢复配置、听歌报告，备份不包含网易云登录凭据。
- 音乐库新增关注歌手、收藏专辑和官方榜单入口，支持歌单编辑与批量操作。

### 播放体验

- Spotify 和 Apple Music 的待播清单支持搜索、键盘选歌和定位当前歌曲。点播搜索结果会保留完整队列。重启后关闭随机播放可恢复之前的顺序。
- 播放时单独保存当前歌曲和进度，减少长队列的重复写入。获取播放地址后可直接加载音频，缓存查询在后台完成。
- 修复手动点播「下一首」后重复播放，以及 Apple Music 切歌时旧拖动误改新歌进度的问题。常见播放错误提供中文提示。
- 「一起听」小窗单独同步进度，播放过程中保留列表焦点和滚动位置。未打开小窗时，日常进度更新不再遍历队列。

### 安装与更新

下载 [NiceNCM-v1.3.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.3.0/NiceNCM-v1.3.0-Installer.exe)（Windows x64，适配网易云音乐 `3.1.44.205670`），确认客户端目录后点击「安装」或「更新」。

请提前保存未完成的内容。安装器会先尝试正常关闭网易云音乐，4 秒后仍在运行就会自动强制退出。如果其他插件占用了同名文件 `msimg32.dll`，安装器会先备份并核对，之后可还原原文件。

[查看自 v1.2.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v1.2.0...v1.3.0)

## [v1.2.0](https://github.com/Asumiv/NiceNCM/releases/tag/v1.2.0)

### Apple Music 液态歌词背景

- 重制窗口内歌词播放器及全屏歌词的动态背景，以当前封面色彩形成缓慢流动的双向局部旋涡；侧栏保留原有背景。
- 将动画画布长边限制在 144 像素，正常绘制最高约 20 FPS，绘制开销较大时自动降低帧率。暂停、缓冲、隐藏页面或关闭动效时停止动画绘制。
- 保持背景模糊与强度可调，支持系统减少动态效果设置。

### 播放体验

- 选择 Hi-Res 音质时，遇到服务端音源不可用或仅有试听版本，按 Hi-Res → 无损 → 极高 → 标准尝试可用完整音源；服务端提供完整降档音源时避免重复请求无需尝试的档位。
- 改用网易云桌面客户端原生日志服务上报在线非试听歌曲的实际播放时长。官方统计是否计入及更新时点仍以网易云云端结果为准。

### 安装与更新

保存播放进度并退出网易云音乐，运行 [NiceNCM-v1.2.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.2.0/NiceNCM-v1.2.0-Installer.exe)（Windows x64）。安装器会替换客户端目录中的 `msimg32.dll`，如有其他插件使用同名文件，请先备份。若主题或插件导致启动异常，可通过独立安装器进入安全模式，保留设置及插件文件。

[查看自 v1.1.1 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v1.1.1...v1.2.0)

## [v1.1.1](https://github.com/Asumiv/NiceNCM/releases/tag/v1.1.1)

### 一起听修复

- 修复一起听独立窗口内点击同步队列切歌及接收对方切歌指令时报错 `boundPlayer.play is not a function` 的问题，统一通过活跃播放会话 / 音乐视图触发播放并透传起始进度 `startPosition`。
- 切换主题界面离开当前会话时自动关闭一起听独立窗口，避免残留孤儿窗口。

### 安装与更新

保存播放进度并退出网易云音乐，运行 [NiceNCM-v1.1.1-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.1.1/NiceNCM-v1.1.1-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 `msimg32.dll`，请先自行备份。

[查看自 v1.1.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v1.1.0...v1.1.1)

## [v1.1.0](https://github.com/Asumiv/NiceNCM/releases/tag/v1.1.0)

### 一起听（独立窗口）

Spotify 与 Apple Music 主题的顶栏声波菜单新增「一起听」独立窗口，对接网易云原版协议与实时信令，可直接与手机端及原版 PC 客户端互通。

- **邀请与加入**：支持搜索互关好友并直接发送站内邀请（「上次一起听」好友置顶展示）、自动创建房间并生成邀请短链一键复制，以及通过粘贴好友链接快速加入他人房间。
- **实时播控与队列同步**：复用客户端原生云信通道并配合心跳与轮询兜底，支持双方实时同步切歌、播放/暂停、进度条拖动与待播队列（含防回环保护与一键同步主窗口队列），同时展示本次与历史累计一起听统计。
- **简洁模式与无边框外观**：进入一起听后可切换至紧凑悬浮简洁模式（双击空白处或点击顶栏切换按钮），显示专辑封面、双人叠放头像、快捷播控与贴边进度条；关闭独立窗口不会退出正在进行的一起听房间，Windows 11 下自动隐藏外框细线。

### Apple Music 主题与听歌识曲

- Apple Music 主题补齐艺人主页、边听边看评论、全站/当前列表搜索、歌单置顶、快捷入口与可自定义主页模块。
- Spotify 与 Apple Music 顶栏声波菜单新增「听歌识曲」，直接调用网易云原生识曲识别电脑当前播放的声音并一键播放结果。

### 安装与恢复

保存播放进度并退出网易云音乐，运行 [NiceNCM-v1.1.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.1.0/NiceNCM-v1.1.0-Installer.exe)（Windows x64）。安装器会替换客户端目录中的 `msimg32.dll`，如有其他插件使用同名文件，请先备份。

若主题或插件导致启动异常，可在安装器中选择「进入安全模式」，下次启动会进入原版界面，插件文件和设置保留。

[查看自 v1.0.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v1.0.0...v1.1.0)

## [v1.0.0](https://github.com/Asumiv/NiceNCM/releases/tag/v1.0.0)

### 插件市场

按 `Ctrl + Shift + P` 打开控制中心，进入「插件市场」搜索、安装和手动更新插件。首批收录插件自检、歌曲速查、极简主题示例与正在听。

- 点开卡片可查看来源、权限和最低版本。「提交插件」会调用系统默认浏览器打开[上架指南](https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md)。
- [GitHub 索引](https://github.com/Asumiv/NiceNCM-Plugins)按需读取，缓存 24 小时。插件包优先通过 fastgit.cc 下载，失败后回退到 GitHub。安装前会校验 SHA256 和插件清单，更新前会检查本地文件是否已被修改。
- 修复第三方主题卡片无法切换的问题。在「插件管理」中可查看兼容性提示和最近 50 条插件诊断记录。

插件与客户端共享执行环境，请只安装可信来源的插件。

### 播放与歌词

- Spotify 和 Apple Music 主页新增「每日拾音」，每天最多推荐 30 首歌曲，支持查看推荐理由和换一批。
- 两套主题的歌词页都可多选歌词，组合原文、译文与罗马音，复制分享卡片或保存为 PNG。
- 改进桌面歌词的逐字动画和对比度，调整 Apple Music 歌词页的动态背景、迷你播放器的进度条和控制中心的快捷键录制提示。
- 原生音频加载失败时，刷新在线音源并重试一次。

### 安装与恢复

保存播放进度并退出网易云音乐，运行 [NiceNCM-v1.0.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v1.0.0/NiceNCM-v1.0.0-Installer.exe)（Windows x64）。安装器会替换客户端目录中的 `msimg32.dll`，如有其他插件使用同名文件，请先备份。

若主题或插件导致启动异常，可在安装器中选择「进入安全模式」，下次启动会进入原版界面，插件文件和设置保留。

[查看自 v0.15.3 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.15.3...v1.0.0)

## [v0.15.3](https://github.com/Asumiv/NiceNCM/releases/tag/v0.15.3)

### 客户端内一键更新
- 控制中心「版本更新」新增应用内下载安装：优先通过 `fastgit.cc` 加速镜像下载安装器到用户 `Downloads` 目录并实时显示进度，镜像不可用时自动回退 GitHub 官方直连。
- 下载完成后自动执行多层完整性校验（HTTPS 与域名白名单、64 位 PE 结构、NiceNCM 身份与目标版本标记，以及来自 GitHub API 的 SHA-256 摘要校验），避免第三方镜像损坏或篡改风险。
- 安装器新增 `--auto-update` 自动更新模式，由客户端拉起后自动关闭网易云音乐、替换 `msimg32.dll` 并重新启动客户端。

### Apple Music 主题与窗口外观
- Apple Music 窗口内歌词播放器新增最大化、还原和全屏切换支持（支持右上角按钮、双击顶部空白、双击大封面或按 `F11`），退出全屏后停留在播放器界面。
- 加粗 Apple Music 歌词原文与翻译字重，提升阅读清晰度。
- Windows 11 启用 DWM 抗锯齿圆角时自动隐藏系统默认 1px 窗口边缘细线（`DWMWA_BORDER_COLOR = DWMWA_COLOR_NONE`），最大化、全屏或切回原版界面时自动恢复默认边框。

### 体积优化
- 使用 Windows 内置 LZMS（4 MiB 单块）无损压缩内嵌 JavaScript 运行时并在构建期逐字节回环校验；移除原生 `<regex>` 依赖、启用 MSVC 体积与全程序优化（`/O1 /Gy /Gw /GL /GR-` + `/LTCG`）并复用系统自带 Universal CRT（零 VC++ 运行库依赖）。
- `msimg32.dll` 从约 1.87 MiB 缩减至约 660 KiB，安装器从约 1.94 MiB 缩减至约 735 KiB（降幅超 60%），功能与界面显示效果完全不变。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.15.3-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.15.3/NiceNCM-v0.15.3-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.15.2 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.15.2...v0.15.3)

## [v0.15.2](https://github.com/Asumiv/NiceNCM/releases/tag/v0.15.2)

### 播放与账号
- 修复切换账号时旧队列可能覆盖新账号队列的问题。切歌失败后保留原歌曲和队列，可再次停止或切歌。
- 修复从私人漫游等动态推荐切换到普通歌单时首次随机播放不生效的问题。
- 退出时若播放队列保存失败或等待超过 1.2 秒，客户端会继续退出，最近一次进度可能未保存。
- 关闭创建歌单、修改曲目和点赞等写入请求的自动重试，降低重复提交风险。

### NowPlaying 与直播输出
- 服务连接失败后自动重试，恢复后补发最新播放状态。慢速 WebSocket 连接不再阻塞其他订阅者，内部服务和网页 API 分别限制并发连接数。
- 减少播放进度变化引起的重复写盘。快速切歌时合并待下载的封面，复用已经保存的相同封面。
- 修复短音频时长显示错误。发布内容超过 512 KiB 时，依次省略逐字歌词、翻译和普通歌词，优先保留歌曲信息与进度。
- 本地歌曲对外使用临时 ID，封面和播放地址留空，避免传出本地文件路径。依赖歌曲 ID 的工具请勿将该 ID 用作长期标识。

### 插件与窗口
- 导入插件时检查脚本语法和重复标识。启用的插件先在内存中加载，加载或文件替换失败时保留原安装包并尝试恢复旧插件。
- Windows 11 优先使用系统 DWM 圆角，改善窗口边缘锯齿。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.15.2-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.15.2/NiceNCM-v0.15.2-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.15.1 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.15.1...v0.15.2)

## [v0.15.1](https://github.com/Asumiv/NiceNCM/releases/tag/v0.15.1)

### Apple Music 全屏歌词性能优化与背景高斯模糊可调
- **背景高斯模糊改为可调且默认关闭**：在 Apple Music 主题设置中新增「背景高斯模糊」（`0% ~ 100%`，默认 `0%` 关闭），关闭时不加载背景图、不创建模糊画布也不运行旋转动画，维持最低显卡占用；调高后改用离屏 `<canvas>` 一次性预烘焙封面模糊与调色纹理（彻底移除运行时全屏实时 `filter: blur(5.4vw)` 与父层叠加滤镜），让合成器只处理轻量小纹理变换。
- **逐词高亮与歌词列表渲染减负**：移除逐帧动态计算的 `filter: drop-shadow(...)`，为 `requestAnimationFrame` 逐词插值加入 `32ms` 帧率节流与百分比量化步进以减少高刷屏无效重绘；移除非当前歌词行的实时 `filter: blur(...)` 与模糊过渡动画，改为纯合成器零开销的透明度阶梯与缩放层次，并顺手修复拖动进度条预览歌词时的 `preview()` 引用错误。
- **全屏合成层清理**：移除全屏工具栏与右下角按钮多余的 `backdrop-filter`，全屏状态下停用后台隐藏区域中的 `.halo` 模糊层与均衡器无限动画。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.15.1-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.15.1/NiceNCM-v0.15.1-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.15.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.15.0...v0.15.1)

## [v0.15.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.15.0)

### 歌单管理、可交互听歌报告与快捷键
- **双主题歌单管理闭环**：Spotify 与 Apple Music 主题均支持直接新建公开/隐私歌单、二次确认删除自建歌单（自动保护「我喜欢的音乐」）以及收藏/取消收藏他人歌单。
- **听歌报告直达交互**：双主题听歌报告的榜单、焦点卡、单曲统计与回忆卡片支持点击曲目直接播放、点击歌手直达歌手页，并补齐在线歌手 ID 统计与文档截图。
- **控制中心自定义快捷键**：在「控制中心 → 快捷键」中支持点击录制自定义界面与播放快捷键，内置冲突检测与一键恢复默认。

### 插件生态与主题模块化
- **冻结版 SDK v1.0 契约与主题示例**：标记 `sdk.apiContractVersion = "1.0"`，对外暴露只读 `sdk.listening` 与 `sdk.recentTracks`，支持插件 `min_nicencm_version` 最低版本校验，并新增第三方主题模板 `examples/ThemeDemo`。
- **Spotify 主题进一步模块化**：将 Spotify 样式（面板、歌词、报告）与界面组件（窗口壳、播放栏、歌单弹窗）拆分至独立模块，并补齐顶栏主页直达按钮与交互验证。

### 网络容错与稳定性修复
- **Aegis 初始化失败与 `/eapi/` 自动降级**：修复直启主题模式下因本地 Aegis 公钥缺失/过期或 `network.initAegis` 返回非 0 导致的 `desktop network initialization failed` 断网问题——补齐 3.1.46 默认参数与 5 秒超时保护、在重复初始化非 0 时先探测 `aegisEncrypt`、监听原生 `network.onEncryptStateChange` 事件，并在 Aegis 不可用或只读 `/xeapi/` 请求失败时通过原生 `channel.serialData` 自动降级到 `/eapi/`（严格禁止写接口二次重放，且不读取登录凭证 Cookie）。
- **同步与界面边界保护**：歌单同步补齐 `ENCRYPT_UNAVAILABLE`、`INVALID_RESPONSE`、`BRIDGE_UNAVAILABLE` 瞬态重试；修复歌手关注状态的空指针风险、Apple Music 网络报错友好中文提示以及双主题快捷键空目标保护。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.15.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.15.0/NiceNCM-v0.15.0-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.14.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.14.0...v0.15.0)

## [v0.14.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.14.0)

### 双主题听歌报告风格焕新
- **Apple Music 主题听歌报告（Apple Music Replay 风格）**：补齐侧栏听歌报告入口并按 Apple Music Replay 视觉体系重构——新增封面弥散光晕 Hero 卡与 `#1` 最常听单曲焦点浮窗、macOS 风格分段控件、封面化 Top 榜单（歌手模式为圆形头像）、平滑三次贝塞尔趋势曲线、类屏幕使用时间圆角时段柱图、年报 Monthly Replay 12 个月卡片墙、SVG 环形里程碑徽章、封面光晕回忆卡以及液态玻璃风格 Replay 分享海报。
- **Spotify 主题听歌报告（Spotify Wrapped 风格）**：重构为炭黑高对比 + 活力荧光绿 + 同心圆弧几何流线 Hero 卡与 `#1` 头号单曲名片，配备高对比实心胶囊切换、左侧强调竖条领衔榜单与无框悬浮曲目行、平滑采样趋势曲线、EQ 频谱听歌时段与聆听风格标签、年报月度胶囊墙、撞色里程碑成就卡及全新 Spotify Wrapped 分享海报。
- **在线封面与外观细项**：本机听歌统计为在线曲目安全记录可选封面链接（本地歌曲仍不保存路径或封面）；Apple Music 主题新增字体、侧栏宽度、卡片圆角、封面背景强度与记录开关等外观细项设置。

### 主题生态、架构模块化与登录稳定性
- **第三方主题生态与自定义样式**：开放插件注册第三方主题与自动注销清理，控制中心支持拖拽/选择一键导入与二次确认卸载本地插件包，并新增实时生效的「自定义样式（CSS）」。
- **Spotify 主题模块化与端口解耦**：将 Spotify 主题拆分为独立职责模块以提升维护性；解耦内部本地桥接动态端口与可配置 NowPlaying 外部端口，避免端口冲突影响 SMTC、桌面歌词与更新检查。
- **首次切换登录恢复修复**：修复首次从原版切换到接管主题时，因加密通道初始化或短暂返回空账号导致概率读取不到登录状态的问题，支持自动重试与 host 账号快照恢复。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.14.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.14.0/NiceNCM-v0.14.0-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.13.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.13.0...v0.14.0)

## [v0.13.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.13.0)

### 桌面歌词与迷你播放器
- **原生透明桌面歌词（Spotify / Apple Music）**：新增基于 Win32 分层窗口与 Direct2D / DirectWrite 渲染的真透明置顶桌面歌词浮窗，支持 60fps 逐字扫色高亮、高对比描边阴影、翻译/罗马音/双行显示与多 DPI 适配；悬停浮现播控、字号、译文、音译、单双行、锁定和关闭工具栏，支持自由拖拽记忆位置；锁定后启用真正鼠标穿透并在悬停时提供浮动「解锁」胶囊。
- **插件弹窗入口统一**：将 Spotify 主题的迷你播放器入口从底栏移入顶栏声波插件弹窗，与 Apple Music 主题保持一致的网格布局（第一行「迷你播放器 | 桌面歌词」，第二行通栏「控制中心」）；支持快捷键 `Ctrl + Shift + L` 开关桌面歌词，并在「控制中心 → 偏好设置」新增桌面歌词细项设置与位置重置。
- **迷你播放器歌词升级**：标准模式支持抽屉歌词（逐字高亮、翻译、罗马音、点击跳转与滚轮浏览），极简模式支持胶囊内联歌词，并优化工具栏图标、字体层次与排版细节。

### 歌词、托盘与底层改进
- **歌词体验优化**：自动将 LRCLIB 补全的繁体中文歌词与曲目信息通过 Win32 原生接口转为简体（自动跳过日语歌词）；切换界面时主动关闭原版桌面歌词，避免切走后卡死残留。
- **托盘与外观**：美化系统托盘右键菜单视觉效果并更新控制中心主题描述。
- **依赖与许可**：升级 MinHook 至 v1.3.4 并添加 AGPL-3.0-only 开源许可证。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.13.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.13.0/NiceNCM-v0.13.0-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.12.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.12.0...v0.13.0)

## [v0.12.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.12.0)

### 界面与主题体验
- **控制中心视觉焕新**：三列等高主题卡片、双卡片分组的偏好设置（新增「重置位置」操作按钮与即时反馈）、以及统一胶囊徽章和自动重载开关的插件管理页，并优化深浅色滚动条样式。
- **多主题外观联动**：控制中心深浅色改用主题真实配色，解决 Apple Music 深色主题（及 Spotify 顶栏高亮时）弹窗误判为浅色的问题；托盘右键菜单与迷你播放器统一跟随当前主题明暗和强调色，浅色模式启动小窗不再闪黑。
- **Apple Music 主题完善**：放大并拉宽悬浮液态玻璃底栏（48px 封面、常显时间与宽屏音量条）；接入与 Spotify 共享的本机听歌时长统计；补齐添加到歌单、从自建歌单移出、待播清单拖拽排序、歌手关注、音乐网盘容量显示、LRCLIB 歌词来源标注与拖动进度歌词预览；修复点红心触发全库重拉和队列 ID 匹配问题。
- **Spotify 主题修复**：播放栏喜欢按钮改为实心爱心图标，修复浅色模式右键菜单背景、迷你播放器激活态主题色和空格键拦截范围，清理早期遗留冗余样式。

### 稳定性、原生服务与安装器
- **播放与系统媒体（SMTC / NowPlaying）**：修复清空 SMTC 时的空指针及失败恢复后元数据空白、退休播放句柄二次 stop 阻塞、`player.dispose()` 失败锁死会话、以及 SQLite 缓存清空后退化为只写不读的问题；NowPlaying 实时同步收藏状态、修复文件输出模板 `{duration}` 恒为 `0`，并将封面下载改为异步且增加断线自动重连。
- **更新检查与本地插件**：原生更新检查兼容 Windows 系统代理，修复 Atom 拉取失败缓存空结果 30 分钟的问题；修复插件路径校验误拒 `comp.json` 等合法文件名与末尾斜杠路径，改进热重载与插件加载失败清理。
- **安装器改进**：增强 `Uninstall` 注册表与多盘符路径探测、文件替换短暂重试、Per-Monitor V2 DPI 声明，并支持带版本号点号的输出文件名。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.12.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.12.0/NiceNCM-v0.12.0-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.11.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.11.0...v0.12.0)

## [v0.11.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.11.0)

### 主页与新发现
- 加宽侧栏，将音乐网盘和播放队列移到资料库。宽屏可同时浏览三张精选横幅和六列封面，窄窗口可用箭头翻看推荐。
- Apple Music 主题默认使用深色和蓝色强调色，保留已保存的外观偏好。优先使用本机苹方，安装包不含字体文件。

### 播放栏与歌词
- 新增悬浮玻璃播放栏和随封面着色的待播清单。将鼠标移到播放栏封面上可看到展开图标，点击进入全屏歌词。点击歌名仍可打开专辑。
- 全屏歌词页补齐喜欢、更多操作、播放进度、随机播放、单曲循环和音量控制。鼠标静止后仍可看到播放控件。

### 安装与更新
保存播放进度并退出网易云音乐，运行 [NiceNCM-v0.11.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.11.0/NiceNCM-v0.11.0-Installer.exe)（Windows x64）。如有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.10.1 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.10.1...v0.11.0)

## [v0.10.1](https://github.com/Asumiv/NiceNCM/releases/tag/v0.10.1)

### Apple Music 资料库
- 「歌曲」合并我喜欢的音乐、自建歌单和本机收藏专辑中的曲目，去重后按歌名排序。「我喜欢的音乐」仍可单独查看。
- 「最近添加」按添加时间展示最新的 50 首歌曲。同一首歌出现在多个来源时，以最近一次添加的时间为准。

### 迷你播放器
- 解决主窗口最小化时迷你播放器也被隐藏的问题。小窗现在有独立的任务栏入口，可继续控制播放。
- Apple Music 主题可从顶栏声波菜单打开迷你播放器，入口与网易云原版一致。快捷键为 `Ctrl + Shift + M`。
- 标准和极简模式均可同步 Apple Music 主题的浅色、深色、跟随系统设置及强调色。修复浅色模式下歌名和切歌按钮不清晰、窗口四角重复描边的问题。

### 安装与更新
保存当前播放进度并退出网易云音乐，运行 [NiceNCM-v0.10.1-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.10.1/NiceNCM-v0.10.1-Installer.exe)（Windows x64）。如已有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.10.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.10.0...v0.10.1)

## [v0.10.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.10.0)

### Apple Music 风格主题（初版）
- 从「控制中心 → 主题界面」点击「Apple Music」即可体验；如需返回，点击「网易云原版」或「Spotify」。这是界面主题，沿用网易云账号、音乐库和播放服务，不连接 Apple Music 订阅。
- 新增专辑与艺人详情、曲目选择和随机播放。打开播放页可查看沉浸歌词，并在「主题设置」调整外观、歌词字号、翻译和音译。
- 切换到 Apple Music 后，点击使用中卡片上的「主题设置」按钮可调整外观与歌词。修复首页「每日推荐」卡片悬停时渐变背景消失的问题。

### 安装与更新
保存当前播放进度并退出网易云音乐，运行 [NiceNCM-v0.10.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.10.0/NiceNCM-v0.10.0-Installer.exe)（Windows x64）。如已有其他插件使用安装目录中的同名 DLL，请先自行备份。

[查看自 v0.9.0 以来的更改](https://github.com/Asumiv/NiceNCM/compare/v0.9.0...v0.10.0)

## [v0.9.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.9.0)

### 插件导入与热重载
- 将插件文件夹、`.zip` 或 ZIP 格式的 `.plugin` 放入网易云音乐安装目录下的 `NiceNCM/Plugins`，在「控制中心 → 插件管理」点击「重新扫描」，无需重启客户端。
- 开发时可打开「自动重载变更」。新增或修改插件时只加载有变化的部分，移除插件时会调用清理回调。压缩包直接在内存中解压。

### 插件设置与权限
- 支持在插件卡片中打开专属设置面板。插件可保存配置、订阅加载完成事件，并调用其他插件导出的接口。
- 文件和原生接口权限默认关闭。插件需在清单中声明权限，用户可在插件管理中逐项授权或撤销。插件与客户端共享页面环境，请只安装可信插件。

### 开发接口与示例
- 新增插件数据目录的文本与二进制读写、目录监听、重命名和删除接口。原生接口支持查询系统运行时间和主屏幕尺寸。
- 新增 DOM 创建、条件等待和防抖工具。参阅[插件开发指南](https://github.com/Asumiv/NiceNCM/blob/v0.9.0/plugins/README.md)和[插件自检示例 ApiDemo](https://github.com/Asumiv/NiceNCM/tree/v0.9.0/examples/ApiDemo)。示例需单独安装。

### 安装与更新
保存进度并完全退出网易云音乐，运行 [NiceNCM-v0.9.0-Installer.exe](https://github.com/Asumiv/NiceNCM/releases/download/v0.9.0/NiceNCM-v0.9.0-Installer.exe)（Windows x64）即可安装或覆盖更新。若其他插件使用同目录的 `msimg32.dll`，请先自行备份。

[与 v0.8.0 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.8.0...v0.9.0)

## [v0.8.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.8.0)

### Spotify 切歌快捷键
- 在 Spotify 窗口按 **Ctrl + ←** 切到上一首，按 **Ctrl + →** 切到下一首。即使当前歌曲已播放超过 3 秒，快捷键也会直接切到上一首。
- 长按只切换一次。在搜索框和评论框中编辑文字时，保留原有的光标移动操作。

### 检查更新
- 手动检查会跳过普通缓存，自动检查间隔缩短至 30 分钟。GitHub API 超时时会尝试公开发布页，网络故障后自动重试。遇到限流时会显示重试时间。

### 本地插件
- 启动时自动加载网易云音乐安装目录下 `NiceNCM/Plugins` 中的插件。完全退出并重启客户端后，可在「控制中心 → 插件管理」查看加载状态。
- 插件与客户端页面共享权限，请只安装可信插件。详见[插件开发指南](https://github.com/Asumiv/NiceNCM/blob/v0.8.0/plugins/README.md)。

### 安装与更新
下载 `NiceNCM-v0.8.0-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装前请保存进度并退出网易云音乐。

[与 v0.7.4 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.7.4...v0.8.0)

## [v0.7.4](https://github.com/Asumiv/NiceNCM/releases/tag/v0.7.4)

### 播放与界面
- 修复从网易云原版切换到 Spotify 后，原版音乐仍在后台播放的问题。切换时会先等待当前歌曲停止，超时则留在原版界面，可手动暂停后重试。
- Spotify 界面中的播放操作失败提示会在 3 秒后自动消失。

### 安装与更新
下载 `NiceNCM-v0.7.4-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.7.3 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.7.3...v0.7.4)

## [v0.7.3](https://github.com/Asumiv/NiceNCM/releases/tag/v0.7.3)

### 界面调整
- 使用 Spotify 时，按 **Ctrl + Shift + P** 打开「控制中心 → 主题界面」，点击 Spotify 卡片上「使用中」左侧的「主题设置」，即可调整外观、音乐库和歌词等选项。
- 移除 Spotify 顶栏的齿轮按钮。打开主题设置会收起控制中心，当前主题保持不变。网易云原版界面不显示该按钮。

### 安装与更新
下载 `NiceNCM-v0.7.3-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.7.2 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.7.2...v0.7.3)

## [v0.7.2](https://github.com/Asumiv/NiceNCM/releases/tag/v0.7.2)

### 修复
- **切回原版及热键注销崩溃**：修复迷你播放器与托盘右键菜单弹窗在加载 `app.html` 竞态窗口内可能调用 `winhelper.initMainWindow`，导致网易云全局 `HotkeyManager` 持有的 `BrowserHost` 观察者指针在弹窗关闭后悬空并引发原生崩溃的问题；现已在弹窗替换文档前屏蔽原版通道调用，并在弹窗生命周期内永久拦截主窗口初始化与全局热键调用。
- **SMTC 退出保护**：为原生 `smtc.cpp` 会话关闭时的 WinRT 事件注销补上异常捕获，防止退出阶段触发未捕获异常。

### 安装与更新
下载 `NiceNCM-v0.7.2-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.7.1 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.7.1...v0.7.2)

## [v0.7.1](https://github.com/Asumiv/NiceNCM/releases/tag/v0.7.1)

### 修复
- **Spotify 窗口缩放**：补全四边与四角共 8 个方向的缩放手柄，扩大圆角内侧命中热区并在调整大小后自动记住窗口尺寸；修复原生圆角在放大窗口时沿用旧尺寸宿主裁剪区导致窗口被截断的问题。
- **切回原版稳定性**：将关闭迷你播放器、注销全局热键和恢复窗口圆角前移到页面重载之前完成，避免在 `pagehide` 卸载临界期继续向即将销毁的 V8 上下文发起原生桥接调用；同时修复 CEF `HookGetLoadHandler` 并发覆盖与后台服务线程异常兜底，解决切换回原版界面概率崩溃的问题。

### 安装与更新
下载 `NiceNCM-v0.7.1-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.7.0 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.7.0...v0.7.1)

## [v0.7.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.7.0)

### 新增
- **独立迷你播放器**：原版网易云与 Spotify 界面均可使用，支持标准与极简双模式、置顶与窗口位置记忆、底部进度条拖动及滚轮调音量，关闭小窗不会停止播放。原版可从顶栏声波菜单打开，Spotify 可从播放栏小窗图标或托盘菜单打开，客户端内快捷键为 **Ctrl+Shift+M**；可在「控制中心 → 偏好设置」调整默认模式、置顶或重置位置。
- **Spotify 系统托盘与主题右键菜单**：点击右上角关闭默认最小化到系统托盘继续播放（可在右上角齿轮「外观 → 窗口」改为直接退出）。托盘右键菜单跟随 Spotify 浅色/深色主题（支持随系统切换），内置当前歌曲信息、上一首/播放暂停/下一首、喜欢与退出操作。

### 改进与修复
- 统一插件快捷面板与控制中心入口，快捷面板里的迷你播放器按钮仅在原版界面显示，避免在 Spotify 界面重复出现。
- 修复 Spotify 歌词页在全屏状态下的裁剪问题。
- 避免独立迷你播放器与托盘弹窗拦截原版托盘右键菜单，提升两种界面切换及托盘弹窗异常时的恢复体验。

### 安装与更新
下载 `NiceNCM-v0.7.0-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.6.0 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.6.0...v0.7.0)

## [v0.6.0](https://github.com/Asumiv/NiceNCM/releases/tag/v0.6.0)

### 新增
- **独立控制中心**：原版与 Spotify 都可以从声波菜单打开，或按 **Ctrl+Shift+P**。主题页直接点卡片切换界面，插件页显示实际加载状态、支持重试失败插件，非核心插件可设为下次启动时停用。
- **Spotify 首页**：新增「继续收听」卡片，按上次暂停位置续播并保留队列；音乐网盘也可从首页快捷打开。
- **Spotify 窗口**：普通窗口的四个外角采用 Windows 原生圆角，最大化和全屏时保持贴边；切回原版不改变原有窗形。

### 改进
- Spotify 播放优先请求 **Hi-Res**，不可用时尝试无损，最终音质以曲目、账户及服务端可用性为准。
- 长播放队列可滚动查看全部歌曲，不再只显示前 100 首；减少进度条和歌词播放时的重复渲染。
- 网易云原版可通过 LRCLIB 补全明确未收录的在线或音乐网盘歌词；已有歌词和纯音乐不受影响。
- 控制中心统一展示版本、检查结果和更新日志。客户端启动时重新检查、运行中每小时检查，仍遵循限流退避；可手动下载安装器，不会自动下载或安装。

### 安装与更新
下载 `NiceNCM-v0.6.0-Installer.exe`（Windows x64）并运行，即可安装或覆盖更新。安装时会尝试关闭正在运行的网易云音乐，请先保存进度。

[与 v0.5.1 的完整变更](https://github.com/Asumiv/NiceNCM/compare/v0.5.1...v0.6.0)
