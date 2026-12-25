# ThemeDemo · NiceNCM 第三方主题示例

这是一个可直接运行的最小第三方主题模板，展示如何仅依赖 **NiceNCM 公开稳定 SDK（v1.0 契约）** 注册并渲染一套完整主题界面，无需触碰任何下划线私有属性。

## 包含的示例能力

- **版本兼容声明**：在 `manifest.json` 中通过 `min_nicencm_version` 声明最低 NiceNCM 版本要求；
- **主题注册与自动清理**：通过 `plugin.themes.register(...)` 注册主题，插件卸载时框架会自动注销；
- **声明式主题设置**：通过 `fields` 声明外观与强调色，自动生成「控制中心 → 主题界面 → 主题设置」配置项并通过 `theme.settings` 实时订阅；
- **公开稳定音乐 SDK**：
  - `music.player` / `music.library`：播放控制与曲库加载；
  - `sdk.presentation`：封面、艺人名与时长格式化；
  - `sdk.listening.open(owner)`：读取本机听歌统计（只读）；
  - `sdk.recentTracks.list(owner)`：读取本机最近播放列表（只读）；
  - `sdk.playlists.create / remove / subscribe`：歌单新建、删除与收藏；
  - `sdk.shortcuts.app`：读取或匹配用户自定义快捷键。

## 如何安装试用

1. 将 `examples/ThemeDemo` 目录打包为 `ThemeDemo.zip`（确保压缩包根目录或一级子目录内包含 `manifest.json` 和 `main.js`）；
2. 在网易云音乐中按 `Ctrl + Shift + P` 打开「控制中心 → 插件管理」，将 `ThemeDemo.zip` 拖入导入区或点击「选择插件包…」一键导入；
3. 切到「控制中心 → 主题界面」，点击新增的 **Minimal Studio** 卡片即可切换体验。
