# 第三方与参考实现说明

## BetterNCM

NiceNCM 在 CEF 页面加载时注入插件框架的方式，参考了 [BetterNCM 的实现](https://github.com/std-microblock/chromatic/tree/v2)。

## fflate

本地插件压缩包使用 [fflate 0.8.2](https://www.npmjs.com/package/fflate/v/0.8.2) 在内存中解压。仓库包含 npm 发行包的 `umd/index.js` 和 [MIT 许可证](third_party/fflate/LICENSE)，版权归 Arjun Barrett 所有。

## CryptoJS

`src/sdk/client-log-crypto.js` 使用 CryptoJS 处理网易云 `feedback/weblog` 的加密。
文件顶部包含 Jeff Mott 和 Evan Vosberg 的版权声明及 [MIT 许可证全文](https://github.com/brix/crypto-js/blob/develop/LICENSE)。

## Apple Music Like Lyrics TTML

`third_party/amll/ttml.js` 是 `@applemusic-like-lyrics/ttml` 的解析/转换代码，采用
AGPL-3.0-only；原始许可证全文保留在文件开头。NiceNCM 只调用其中的 `TTMLParser` 和
`toAmllLyrics`。再分发本仓库或包含该文件的 DLL 时，请遵守 AGPL-3.0-only 的源码提供
义务。

## CEF 91 C API 头文件与 MinHook

- `third_party/cef/`：CEF 91.1.23 C API 头文件，保留原始 BSD 风格版权声明，详见
  `third_party/cef/README.md`。
- `third_party/minhook/`：MinHook 1.3.4，BSD 2-Clause，详见
  `third_party/minhook/README.md` 与 `third_party/minhook/LICENSE.txt`。

## LRCLIB

原版网易云音乐、音乐网盘与主题歌词页在网易云与 AMLL 均无可用歌词时，会向公共歌词服务
[LRCLIB](https://lrclib.net/docs)（`https://lrclib.net/api/get`）发送曲名、歌手、专辑（如有）与时长查询匹配歌词，不发送账号、Cookie、本地文件路径或音频数据。

## NiceNCM 项目模块

- `native/now_playing.cpp/.h`：仅监听 `127.0.0.1:9863` 的 NowPlaying
  HTTP/WebSocket 服务、文件输出与封面下载。
- `src/sdk/now-playing.js`、`src/sdk/now-playing-transport.js`、
  `src/sdk/play-history.js`、`src/sdk/play-report.js`：连接 NowPlaying 服务、记录播放历史并上报播放事件。
- `test/sdk.test.mjs`、`test/helpers/sdk-environment.mjs`：无网易云客户端的 SDK 集成测试。

网易云音乐、Spotify、Apple / Apple Music 及相关商标归其各自权利人所有。本项目与网易、
Spotify、Apple 没有隶属或授权关系；使用前请自行评估客户端注入、账号接口与第三方许可证
带来的风险。
