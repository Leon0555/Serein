# Serein 2.1.0-alpha.1 · 浏览与定位

第一批开发预览，面向 Windows 11 x64。素材库既是可操作的示例，也可以作为新项目的标准页面。所有目录和记录均为内置样本，程序不扫描个人文件夹。

## 从哪里开始

| 入口 | 路径 |
| --- | --- |
| Serein Atelier | 布局示例 → 素材库。点击「使用示例」查看、切换和复制 React 或 Rust 代码 |
| Serein Native | 侧栏「素材库」或 `Ctrl + 7` |
| 独立应用 | Native 包的 `Examples/Library.exe` 是完整模板，`Examples/Browse.exe` 是三个控件的最小示例 |
| 通用 Skill | 在解压后的 `serein` 目录使用下方命令。无需覆盖已安装的稳定版 |

## 建议试用

1. 在「设计 → Serein → 品牌」翻到第 3 页。7 个文件分三页，末页只剩「说明.txt」。
2. 点「归档」旁的箭头，只展开目录。选中下面的「品牌」后应显示「旧版标识.svg」。切回原目录，显示第一页。
3. 缩窄窗口。打开路径中的省略菜单，按 Esc 后焦点回到入口。再打开菜单，选「Serein」返回上级。目录树、路径和文件区应一致。
4. 选「待整理」核对空状态。用方向键移动和收展，用 Enter 进入目录。
5. 选中「设计 → Serein → 图标」。两端均以缩进提示层级，选中底色连续。辅助线由接入组件的项目按需开启。

## 在新项目复用

在下列命令中把目录换成新建的空目录，已有工程使用 `components --project` 查询。查询只读，不会安装依赖或升级。

```powershell
node scripts/serein.mjs components 文件树 --target tauri
node scripts/serein.mjs components 返回上级 --target native --json
node scripts/serein.mjs create ./Arbor --layout assets --target native --id arbor --name Arbor
node scripts/serein.mjs components --project ./Arbor
```

可将目标换为 `desktop`、`react` 或 `tauri`。三者使用 React 的 `@serein/ui` 和 `@serein/layouts`。原生项目直接使用 `serein-native`。参考[公开入口与数据约定](../../browse.md)。

## 目录树修订验证

本次修订在两个组件库和「素材库」模板中默认关闭辅助线。React 通过 `variant="lineGuides"` 开启，Rust 通过 `tree.variant = TreeListVariant::LineGuides` 开启。模板的配置方式见上方数据约定。

| 验证 | 结果 |
| --- | --- |
| Atelier | 6 项素材库检查及 1 项组件库键盘导航检查通过，覆盖 5 套主题。另在打包程序中查看明暗和窄窗状态 |
| 设计值与浏览器 | 设计值 7 项、浏览器 8 项通过。切换辅助线保留展开、选中与缩进 |
| 便携版 Atelier | 3 项通过，包括启动、图标、版本与许可 |
| 通用 Skill | 18 项通过，包含离线查询、生成工程、升级与回退 |
| Rust 工作区 | 59 项优化构建测试通过。独立工程实测显示和隐藏辅助线时的方向键与 Enter 操作，核对了翻页 |
| 三种 React 宿主 | Electron 和网页实测，Tauri 通过前端构建。复制的 TSX 与 Rust 两份代码均在独立工程编译 |

原生程序使用 Windows x64 GNU 工具链。本轮未执行远端 CI、MSVC 构建或完整 Tauri 窗口测试。2.0.1 的 Atelier 和 Skill、2.0.0 的 Native 仍为稳定版本。筛选、多选、时间与命令面板留给第二批。
