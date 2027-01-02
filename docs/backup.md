# 构建与交付

[项目首页](../README.md)　·　[创建应用](reuse.md)　·　[许可全文](../LICENSE.md)　·　[第三方声明](../THIRD-PARTY.md)

## 从源码构建

使用 Windows 11 x64、Node.js 24、pnpm 11.25.0 和 PowerShell 7。在仓库根目录运行下列命令。首次构建需要联网获取第三方依赖。首次启动桌面程序还需要 Electron 运行时。

~~~powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm kit
~~~

| 目标 | 命令或位置 |
| --- | --- |
| 启动工作台 | `pnpm start` |
| 生成 Windows 便携目录 | `pnpm portable`，输出到 `release/<版本>/Atelier/`，同名目录不会被覆盖 |
| 构建 Serein Native | 参考 [Windows 构建说明](../native/README.md#构建便携版)。可执行文件和声明位于 `native/target/portable/Native/`。 |
| 取得通用 Agent Skill | 读取 `.cache/serein-kit.json` 中的 `folder`。该目录已包含脚本、模板和本地组件归档。 |
| 在其他项目使用 | 参考[桌面与 React 接入指南](reuse.md)。不需要运行 Atelier。 |

## 验证

- `pnpm test:design` 验证预设兼容、CSS 和独立的 TypeScript、Rust 模块。本地缺少 Rust 编译器时会跳过编译项，Windows CI 完整执行。
- `pnpm test` 用临时配置运行桌面和浏览器测试。浏览器测试使用 Edge。
- `pnpm test:kit` 检查模板、升级和回退。跨版本测试需要完整的 Git 历史或本地已有 `v1.0.0` 对应的提交。
- `pnpm test:portable` 检查已生成的程序图标、文件属性、许可声明及启动行为。
- [Tauri 桌面模板](../skills/serein/references/tauri.md)在单独的 Windows 作业中生成 Lumen，按随套件提供的锁文件编译 EXE 并运行原生测试。Windows 11 x64 桌面实测可用 `node tests/kit/tauri-win.mjs "<解压目录>/serein-lumen.exe"`，需要 PowerShell 7 和 WebView2。测试使用临时配置，检查窗口、托盘、单实例和重启后的偏好。
- [Windows 工作流](../.github/workflows/windows.yml)验证工作台、浏览器和 Tauri 应用。[原生工作流](../.github/workflows/native.yml)比对 Atelier 导出与组件库设计值，构建原生程序、独立示例和通用 Skill。发布时分别核对三个 ZIP 的摘要和解压内容。

## 分发时保留什么

按 [Apache 2.0 第 4 条](../LICENSE.md)提供许可副本并保留相应声明。分发修改版时，需在修改过的文件中明确标注变更。[维护者声明 · No Anthropic](../README.md#维护者声明--no-anthropic) 独立于许可。

| 交付物 | 随附文件 |
| --- | --- |
| Serein 源码 | 根目录 `LICENSE.md`、`TRADEMARKS.md` 与 `THIRD-PARTY.md`，及相关上游版权声明。 |
| Tauri 应用目录 | 应用 EXE、`SEREIN-LICENSE.md`、`THIRD-PARTY.md` 和 `RUST-NOTICES.txt`。 |
| Native 便携目录 | `Serein Native.exe`、`README.md`、`Examples/`、`LICENSE.md`、`TRADEMARKS.md` 和随包的 `THIRD-PARTY.txt`。 |
| Atelier 便携目录 | `SEREIN-LICENSE.md`、`TRADEMARKS.md`、`THIRD-PARTY.md`、Electron 的 `LICENSE` 和 `LICENSES.chromium.html`。保留整个目录。 |
| 通用 Agent Skill | 完整的 `serein/`，根目录包含 `LICENSE.md` 和 `TRADEMARKS.md`。Codex 界面信息位于 `agents/openai.yaml`。 |
| 模板生成的项目 | 项目根目录的 `SEREIN-LICENSE.md`、依赖归档和锁文件。自有业务代码可以单独选择许可。 |
| 新模板的桌面产品或网站 | 检查便携目录或网页 `dist/` 内的 `SEREIN-LICENSE.md` 和 `THIRD-PARTY.md`。旧版或自定义构建需要单独核对。 |
| 单独取用组件 | 工作区内的组件包与宿主适配包均随附 `LICENSE.md`。项目所用第三方组件仍需逐项核对，见[第三方说明](../THIRD-PARTY.md)。 |

对外分发前，检查自己的应用名称、图标、个人设置、日志与本地路径。使用不同版本的套件升级应用后，按来源逐项核对许可。旧版备份、草稿附件和既有独立授权各自适用当时的条件。
