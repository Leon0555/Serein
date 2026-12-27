# Serein 2.1.0-alpha.2 · 筛选与执行

从一个目录的 7 个文件里找出 09:30 起更新的 PNG 和 SVG。两项筛选可以叠加，清除时保留当前位置。整页可作为项目模板，六个控件也可单独使用。

示例使用内置素材清单，不扫描本机文件。

| 从哪里开始 | 可以试什么 |
| --- | --- |
| Serein Atelier → 布局示例 → 素材库 | 用「使用示例」切换 React 与 Rust 原生代码，复制包含六个组件的完整示例 |
| Serein Native → 素材库，或按 `Ctrl+7` | 用键盘导航目录、输入时间、执行命令 |
| Native → `Examples/Library.exe` | 直接运行由通用 Skill 生成的独立素材库 |
| Native → `Examples/Browse.exe` | 运行「使用示例」里可复制的 Rust 程序。它用 3 条精简样本展示六个控件 |

## 试用流程

任选 Atelier、Native 或 Library 中的一个入口即可。默认位于「资料库 / 设计 / Serein / 品牌」。目录沿用第一批确认的缩进样式，接入时可按需开启辅助线。

| 操作 | 预期结果 |
| --- | --- |
| 1. 选中「图标」，按 ↑ 和 Enter 返回「品牌」 | 7 项，分为 3 页 |
| 2. 翻到最后一页 | 仅有 `说明.txt`，不能再往后翻 |
| 3. 在「文件类型」勾选 PNG，再搜索并勾选 SVG，按 Esc | 5 项，回到第 1 页，PNG 仍保留 |
| 4. 在「更新不早于」输入 `09:30` 后按 Enter，或点击时钟图标选择时、分并确认 | 只剩 `落霞.svg`、`启动画面.png`、`托盘.png`。恰好 09:30 更新的文件也包含在内 |
| 5. 输入 `24:00` 并按 Tab，然后改成 `23:59` 确认 | 前者保留原输入并提示修正，后者明确显示「没有匹配的文件」 |
| 6. 按 `Ctrl+K`，输入「清除筛选」并执行 | 仍在当前目录，回到 7 项的第 1 页。也可用英文关键词 `clear filters` |
| 7. 缩窄窗口，从路径省略号返回上级，再展开「归档」并进入其中的「品牌」 | 仅显示 `旧版标识.svg`。若窗口已变为上下排列，可直接点路径中的上级 |

## 在项目中使用

[组件约定和最小示例](../../browse.md)包含 6 项能力的 React 和 Rust 原生用法。网页用按钮打开命令面板，保留浏览器的 `Ctrl+K`。Electron、Tauri 和原生模板支持窗口内快捷键。

在预览套件解压出的 `serein` 目录下执行以下命令。创建项目时指定尚未使用的目录，查询已有项目时用 `--project` 读取实际版本。无需替换已安装的技能。

```powershell
node scripts/serein.mjs components 多选下拉 --target native
node scripts/serein.mjs components 命令面板 --target tauri
node scripts/serein.mjs create ./Arbor --layout assets --target native --id arbor --name Arbor
node scripts/serein.mjs components --project ./Arbor --json
```

创建目标可选 `desktop`、`tauri`、`react` 或 `native`。旧工程可单独查询组件和示例的兼容情况。升级不会自动改写现有业务页面。

## 本地验证

本轮通过 177 项自动化检查，另做了示例编译和窗口试用。

| Atelier | Rust | 设计系统 | 浏览器 | 通用 Skill | 便携包 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 75 | 66 | 7 | 8 | 18 | 3 |

- 在 Windows 11 x64 运行 Atelier 和 Native 便携版，并操作两个独立 Rust 示例。检查落日浅色、夜幕深色、自定义圆角、关闭或减少动效、窄窗和键盘焦点。
- 生成 Web、Electron、Tauri 和原生项目。分别从 React 套件 2.0.1 与原生库 2.0.0 升级再回退，核对宿主、品牌、依赖锁定和本地业务修改。
- 12 个独立 TSX 示例通过类型检查。素材库的 React 和 Rust 示例均可独立编译。Web 在 Edge 运行，Electron 使用实际窗口。通过预览包的 Skill 创建关闭命令面板的 Electron 项目，确认按钮和快捷键一并停用，文件筛选与清除仍可操作。Tauri 前端通过构建与模拟窗口桥接检查。Rust 示例用 Windows x64 GNU 工具链编译。输入法选词和按键长按由事件测试覆盖。
- 早期实窗已从窄窗路径菜单进入「归档 → 品牌」。复测时，向后台窗口发送方向键会把焦点移到分隔条。新增的 Rust 测试模拟切出并返回前台，验证两次右方向键和回车能进入正确目录。最终便携包的这段前台实键操作仍待复核。
- 本地预览尚未在远端运行 Windows CI，未验证 MSVC 下的完整 Tauri 窗口和实体中文输入法选词。稳定版本与本机已安装的 Skill 保持不变。
