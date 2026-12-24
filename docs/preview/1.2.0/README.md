# Serein 1.2.0 · 跨技术栈设计系统验收

[下载 1.2.0](https://github.com/Leon0555/Serein/releases/tag/v1.2.0)　·　[设计值指南](../../design.md)　·　[组件手册](../../components.md)　·　[Windows CI](https://github.com/Leon0555/Serein/actions/runs/51563318915)

## 从一个旧预设开始

在 1.1.0 的工作台选「海洋」、深色、紧凑，把卡片圆角设为 15 px，保存预设。关闭程序后，用同一个测试配置启动 1.2.0。工作台与预设列表均保留原值。应用该预设后，Rust 预览中的卡片圆角为 15，深色强调色为 `0x80B7FFFF`。

## 已验证

| 验收入口 | 结果 |
| --- | --- |
| 工作台导出 | 主题预设 JSON、设计值 JSON、CSS、TypeScript、Rust 五个文件分别与代码预览一致。旧预设可读取，设计值 JSON 不会被误当作可编辑预设 |
| 跨端消费 | Edge 验证五个主题的浅深色、手动覆盖与减少动效。Windows CI 编译并运行独立 TypeScript 和 Rust 示例，检查自定义主题、尺寸、阴影与动效 |
| 组件库 | 八组示例中的 22 段调用代码通过编译。验证键盘切换、表单校验、禁用状态、菜单焦点返回和出错后重试 |
| 三个模板 | 从 1.1.0 创建 Electron、Tauri 和 Web 项目，升级到 1.2.0 后回退。原有 70 个文件内容恢复一致。回退后新增的组件归档仍留在 `vendor/` 中 |
| Windows 11 x64 | 实测 Atelier 便携版和由 Skill 创建的 Lumen。Tauri 程序完成 Rust 调用、标题栏操作、窗口还原、托盘收起、单实例唤回及重启后的偏好恢复 |

[验收提交 f09ba91](https://github.com/Leon0555/Serein/commit/f09ba917c2d1316258c145c428efef1f7c6b857b) 的 Windows CI 共通过 66 项检查，含 3 项 Rust 原生测试。可在安装锁定依赖后执行 `pnpm test:design`，其余步骤见[构建与交付](../../backup.md)。

## 范围

Atelier 使用 Electron。Tauri 模板使用 WebView2。导出的 Rust 模块提供设计值，原生 GUI 仍在[路线图](../../roadmap.md)中。此次未实测 macOS、Linux 或 Windows ARM64。
