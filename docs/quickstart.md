# Serein 2.7.0 快速上手

Serein 为 React 网页、Electron、Tauri 和 Rust 原生桌面应用提供组件、主题与页面模板。已有项目可以先选一个页面试用。

**[下载通用 Agent Skill 2.7.0（ZIP）](https://github.com/Leon0555/Serein/releases/download/v2.7.0/Serein-Agent-Skill-2.7.0.zip)**　·　[查看界面与示例](https://github.com/Leon0555/Serein/tree/v2.7.0)

开发只需下载上面的 Skill。Atelier 和 Serein Native 是可选的预览工具，无需克隆仓库或从 npm、crates.io 安装 Serein。

## 1. 安装 Skill

以 Windows 11 x64 和 Codex 为例。

1. 准备 [Node.js 24](https://nodejs.org/)，用于运行 Skill 脚本。
2. 解压 ZIP，把完整的 `serein` 文件夹放进 `%USERPROFILE%\.agents\skills\`。目录不存在就新建。已有同名 Skill 时先备份，避免重复安装。
3. 打开 PowerShell，运行下面的命令。显示 `2.7.0` 即可。

```powershell
node "$HOME\.agents\skills\serein\scripts\serein.mjs" version
```

在 Codex 中打开项目，新建对话并输入 `$serein`。如果列表中找不到它，检查 `serein\SKILL.md` 是否多嵌套了一层目录，再重启 Codex。使用其他工具或命令行，见[完整接入指南](https://github.com/Leon0555/Serein/blob/v2.7.0/docs/reuse.md)。

## 2. 复制一句给 Codex

**已有项目，先试一个页面**

> $serein 请检查当前项目的技术栈和依赖，评估如何用 Serein 2.7.0 改造设置页。保留现有框架、构建方式和业务逻辑。先列出可直接复用的组件、需要修改的文件和兼容风险，等我确认后再动手。

**新建项目，在空目录中开始**

> $serein 用 Serein 2.7.0 创建一个 Electron 阅读清单应用。使用海洋主题和悬浮侧栏，支持添加书名、按阅读状态筛选，重新打开后保留记录。请检查开发环境，完成后运行并验证。

新项目可把 Electron 换成 React 网页、Tauri + React 或 Rust 原生 GUI（egui）。React 模板建议使用 pnpm 11.25.0。Rust 原生和 Tauri 还需 Rust、Visual Studio C++ 构建工具和 Windows SDK，Tauri 另需 WebView2。

**Rust 原生桌面应用**

> $serein 用 Serein 2.7.0 的 Rust 原生组件库和 egui 创建阅读清单应用。使用宝石主题，支持添加书名和筛选阅读状态。请用 Rust 直接绘制窗口，无需 Electron 或 WebView。

## 3. 以后如何升级

如果项目由 Serein 模板创建并管理，先安装新版 Skill，再在项目中告诉 Codex：

> 把本项目使用的 Serein 升级到最新版本。

Skill 会先检查兼容性和本地改动。升级验证后，你会收到一份组件复用建议，确认后再实施。手动接入组件的项目请先[核对接入方式](https://github.com/Leon0555/Serein/blob/v2.7.0/docs/reuse.md)，避免直接套用模板升级流程。

---

[组件索引](https://github.com/Leon0555/Serein/blob/v2.7.0/docs/browse.md)　·　[Codex 技能安装说明](https://learn.chatgpt.com/docs/build-skills)　·　[Apache 2.0](https://github.com/Leon0555/Serein/blob/v2.7.0/LICENSE.md)　·　[维护者声明 · No Anthropic](https://github.com/Leon0555/Serein/tree/v2.7.0#维护者声明--no-anthropic)
