# NiceNCM 0.3.0 交付验证

验证时间：2026-12-18（Asia/Singapore）  
目标客户端：网易云音乐 `3.1.44.205670`（CEF 91，Windows x64）  
最终构建：`build/msimg32.dll`，860,160 字节，SHA-256
`F9FBC910F45210696A138EDB9CB71AA48B8EE112BFF8DE24BDC2666DBDBA99D1`

## 自动化测试

`build.ps1` 完整编译 MinHook、代理、CEF Hook、NowPlaying 和 `dllmain.cpp` 后，执行：

```text
node --test --test-isolation=none test/framework.test.mjs test/runtime.test.mjs test/sdk.test.mjs test/native.test.mjs
```

结果：**19/19 通过**（0 失败、0 跳过，约 0.22 秒）。其中新增 `test/sdk.test.mjs` 有 8 项，
覆盖：

- SDK 完整接口表面与版本（17）；
- 账号、歌曲详情/搜索/播放地址、歌单分页/喜欢/增删、推荐和 native 加密请求参数；
- LRC/YRC 逐字、翻译、音译、当前行与行内进度；
- `music.createSession` 的真实状态机：原生 load/play/pause/seek、音量、喜欢与自动切歌；
- NowPlaying 本地传输：开关请求、`combined/player/track/progress/lyric` 推送、关闭广播；
- 播放历史的开始事件、Cookie 仅交给 native、EAPI 请求体加密（不访问真实网络）；
- 界面切换的配置保护、缺配置自动恢复、不写坏模式标记；
- 主题设置字段解析、默认值、写入校验与订阅通知。

额外执行并通过：

```text
node --check build/runtime.js
node --check tools/check-nowplaying.mjs
```

## 实际客户端验证

先在隔离副本 `build/check-spotify/` 中验证，不触碰真实安装；最后才更新真实安装。

1. **接管流程**：从原版顶栏声波按钮打开 NiceNCM 面板（`v0.3.0`），点击「切换到 Spotify
   界面」。原版完成文档提交后，NiceNCM 替换前端并挂载暗色 Spotify 界面；主页推荐、侧栏
   导航、底部播放器和设置都可见。关闭并重新启动客户端后直接进入 NiceNCM 界面，证明
   接管标记与数据在真实重启后保持。
2. **播放与持久化**：实际加载并播放歌曲，进度从 `0:01` 前进到 `1:13`；暂停后重启，页面
   恢复为同一队列、同一首歌曲、同一进度并保持暂停。歌词页可显示翻译/原文与封面取色。
3. **返回原版**：点击「返回网易云原版」会持久化队列/进度、停止原生播放器并重载，原版
   界面与顶栏声波按钮恢复正常；随后可再次切换到 Spotify。
4. **NowPlaying HTTP/WebSocket**：在界面设置开启「网页 API」后，
   `node tools/check-nowplaying.mjs` 返回状态、完整 `/api/query` 以及四条 WebSocket 初始
   事件：`Track`（duration 325000 ms）、`Lyric`、`PlayerPauseState`、`PlayerProgress`。
   播放/暂停期间实时收到 `PlayerProgress` 与 `PlayerPauseState` 变更。
5. **NowPlaying 文件输出**：开启「直播软件文件输出」后生成
   `title.txt=趁早`、`author.txt=张惠妹`、`custom.txt=张惠妹 - 趁早`、
   `Settings/settings-output.json` 与可解码的 `cover.jpg`（JPEG：`FF D8 FF E0`）。
   关闭开关后四个输出文件全部被清理。
6. **关闭即拒绝**：关闭网页 API 后 `/nicencm/status` 为
   `webApi:false,fileOutput:false`，`/api/query` 返回 HTTP 403，新 WebSocket 握手被拒绝。
7. **内部接口鉴权**：未携带运行时每进程随机令牌的
   `POST /nicencm/configure` 返回 HTTP 403 且不改变开关；带令牌的网页设置可正常开启、
   写入实时播放数据并关闭。
8. **真实安装**：真实客户端安装目录的 `msimg32.dll` 更新为上述最终构建，旧 DLL 备份在
   会话目录 `real-msimg32.before.dll`（207,360 字节）。正常启动后直接进入 NiceNCM 的
   Spotify 界面，进程路径为 `D:\Program Files\NetEase\CloudMusic\cloudmusic.exe`。

截图见 [spotify-takeover.png](spotify-takeover.png) 与
[spotify-nowplaying-settings.png](spotify-nowplaying-settings.png)。

## 验证中修复的实际问题

- 在 `on_load_start` 的临时空文档上立即 `document.write` 会被 CEF 后续提交覆盖，导致
  `appendChild` 空引用。改为等待原文档提交后再替换并等待 `body` 就绪。
- 主题设置解析器对对象误用 `JSON.parse` 转字符串，导致所有歌词字段被静默丢弃。
- NowPlaying 的配置响应中 Windows 路径没有 JSON 转义，导致前端 `response.json()` 失败。
- 关闭 NowPlaying 时此前未向 native 下发禁用，导致 API 仍可读；现在关闭会断开 WebSocket
  并让 `/api/*` 返回 403。
- WebSocket `Track.duration` 单位最初错误地取成 0；改为毫秒数并增加服务端整数 JSON 解析。
- 从 Spotify 返回原版时统一走会话 `leave()`，避免快捷键直接重载跳过持久化。

## 未包含或降级的部分

- 只迁入了参考包中用户指定的 Spotify 主题；没有迁入 AMLL、Folia 两套主题和参考 SDK
  的第三方插件商店/热加载 API。
- 参考 DLL 私有 V8 帮助函数（本地封面缓存 `cacheLocalArtwork`、逐帧 SMTC 时间线
  `updateSystemTimeline`、托盘右键原生光标 `cursorPosition`）未在新 DLL 中复刻；本地
  音乐播放与非本地封面正常，相关系统媒体辅助会降级。
- NowPlaying 没有实现参考实现中更丰富的歌词源设置/音频设备等管理页面；当前提供本项目
  README 中列出的查询、WebSocket 事件和 OBS 文件输出。
