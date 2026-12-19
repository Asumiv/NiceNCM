# 第三方与参考实现说明

NiceNCM 的音乐 SDK、前端接管流程和 Spotify 界面不是从零发明的。主要参考是用户提供的
`D:\Download\EnhanceNCM-sdk17-x64`（EnhanceNCM SDK 17）。原发布包没有附带统一的源代码
许可证文件；本项目只保留为互操作、兼容和继续开发所必需的适配代码，不包含原包的
`msimg32.dll` 二进制。各来源如下：

## EnhanceNCM SDK 17

- `src/sdk/*.js`：对参考包 `EnhanceNCM/EnhanceNCM-sdk.js` 中 SDK 17 模块的移植与精简。
  名称、持久化键和内部共享接口从 `EnhanceNCM` 改为 `NiceNCM`，错误类型改为
  `NiceNCMError`，并删除了对参考 DLL 私有 V8 扩展的硬依赖。
- `src/ui/local-files.js`、`src/ui/tray.js`、`src/ui/frontend.js`：参考
  `EnhanceNCM-page.js` 的本地文件、托盘菜单和直接入口流程重新实现。NiceNCM 的入口
  通过 CEF `on_load_start` 注入，因此接管发生在原始文档提交后的下一帧，而非参考实现的
  context-created 阶段。
- `themes/Spotify/theme.js`、`themes/Spotify/settings.json`：来自参考包
  `EnhanceNCM/Themes/Spotify/` 的 Spotify 主题，已改为注册到 NiceNCM 的
  `sdk.themeSettings` / `themes.register` 接口，并将品牌、事件名、存储键与原生桥名称
  改为 NiceNCM。界面样式与原有交互逻辑保留。

## CryptoJS

`src/sdk/client-log-crypto.js` 从参考 SDK 内嵌的 CryptoJS 1.x 构建中提取，仅用于复现
网易云 `feedback/weblog` 加密。CryptoJS 使用 MIT 许可证，原版权与许可声明完整保留在
该文件顶部。此文件不包含 AMLL TTML 部分；TTML 解析器单独位于
`third_party/amll/ttml.js`。

## Apple Music Like Lyrics TTML

`third_party/amll/ttml.js` 是 `@applemusic-like-lyrics/ttml` 的解析/转换代码，采用
AGPL-3.0-only；原始许可证全文保留在文件开头。NiceNCM 只调用其中的 `TTMLParser` 和
`toAmllLyrics`。再分发本仓库或包含该文件的 DLL 时，请遵守 AGPL-3.0-only 的源码提供
义务。

## CEF 91 C API 头文件与 MinHook

- `third_party/cef/`：CEF 91.1.23 C API 头文件，保留原始 BSD 风格版权声明，详见
  `third_party/cef/README.md`。
- `third_party/minhook/`：MinHook 1.3.3，BSD 2-Clause，详见
  `third_party/minhook/README.md` 与 `third_party/minhook/LICENSE.txt`。

## NiceNCM 自有实现

以下部分是为本项目新写的，不是参考包复制：

- `native/now_playing.cpp/.h`：仅监听 `127.0.0.1:9863` 的 NowPlaying
  HTTP/WebSocket 服务、文件输出与封面下载；不依赖参考 DLL。
- `src/sdk/now-playing.js`、`src/sdk/now-playing-transport.js`、
  `src/sdk/play-history.js`、`src/sdk/play-report.js`：参考 SDK 17 行为在 NiceNCM
  桥上的连接层，以及向参考包私有 V8 扩展的回退实现。
- `test/sdk.test.mjs`、`test-utils/sdk-environment.mjs`：无网易云客户端的 SDK 集成测试。
网易云音乐、Spotify 及相关商标归其各自权利人所有。本项目与网易、Spotify 没有隶属或
授权关系；使用前请自行评估客户端注入、账号接口与第三方许可证带来的风险。
