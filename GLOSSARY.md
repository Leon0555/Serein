# Serein 术语表

[使用指南](docs/reuse.md)　·　[架构决策](docs/adr/README.md)　·　[使用许可](LICENSE.md)

| 名称 | 在项目中的含义 |
| --- | --- |
| Serein | 可复用的界面框架。包含样式、组件、布局、窗口适配、模板与开发工具。 |
| Serein Atelier | 用真实组件调试主题、动效和窗口的独立桌面工作台。终端应用可以单独运行。 |
| 落霞 | Atelier 的固定品牌图标。切换[十套界面主题](docs/design.md)时标志保持不变。 |
| 预设 | 在工作台中保存的一组外观与交互偏好。导出的主题或动效文件有各自的格式版本。 |
| 设计值 | 由预设解析出的配色、排版、间距、圆角、阴影和动效等参数。跨端交换使用 `serein.design`，可编辑的主题预设使用 `serein.theme`。 |
| 技能套件 | `pnpm kit` 生成的完整 `serein/`，遵循 Agent Skills 格式，内含通用说明、可选的 Codex 元数据、脚本、模板、组件归档和锁文件。 |
| Serein Native | Rust 原生组件库、可独立运行的组件演示和示例工程。使用 egui 和 eframe，读取和 Atelier 同源的设计值。 |
| 独立项目 | 拥有自己名称和版本的产品。三类 React 模板共用四个基础包，Rust 原生模板使用本地 Cargo 依赖。监控模板按宿主加入图表包。 |
| 便携版 | 包含程序及许可声明的 Windows 目录。Electron 自带运行时，Tauri 使用系统 WebView2，Rust 原生示例直接绘制。便携描述的是部署方式，偏好文件的位置由应用决定。 |
| 框架版本 | `package.json` 的 `serein.version`，或原生工程 `serein.lock` 中的 `version`。决定 `vendor/` 中参与构建的包。 |
| 应用版本 | 独立项目的 `package.json` 或 `Cargo.toml` 中的 `version`，如拾光 0.1.1。写入成品属性，独立于框架版本。 |
| 回退点 | 一次显式升级前的依赖清单、锁文件和随升级改动的原版构建脚本。原生工程记录切换前的源码版本和摘要。还原点位于项目本地的 `.serein/`。 |
| Apache 2.0 | Serein 自有内容所用的开源许可。品牌权益及第三方材料另行说明。 |
| [维护者声明 · No Anthropic](README.md#维护者声明--no-anthropic) | 维护者禁止一切与 Anthropic 相关的使用。该声明不改变 Apache 2.0 授予的权利，也不增加许可条件。 |
