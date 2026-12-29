# Serein 2.2.0 · 素材选择、编辑与恢复

在素材库中选择多项、批量移出、原位改名，再把误操作整组撤销。React 和 Rust 原生界面共用同一套操作规则。

## 分开下载

| 下载 | 用途 |
| --- | --- |
| [Atelier · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.2.0/Serein-Atelier-2.2.0-win-x64.zip) | 解压后运行 `Atelier/Serein Atelier.exe`，进入「布局示例 → 素材库」 |
| [Serein Native · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.2.0/Serein-Native-2.2.0-win-x64.zip) | 运行 `Native/Serein Native.exe`。独立记录管理示例位于 `Native/Records.exe` |
| [通用 Agent Skill](https://github.com/Leon0555/Serein/releases/download/v2.2.0/Serein-Agent-Skill-2.2.0.zip) | 保留完整的 `serein/` 目录。支持 Electron、Web、Tauri 与 Rust 原生项目 |

## 试用新交互

- **连续选择**　选中第一项，按住 Shift 点第三项，再按住 Ctrl 点第二项。右击选中项保留组内选择，右击组外条目改为单选。换页、切换目录或提交筛选会清空选择。
- **就地改名**　按 F2 或从菜单改名。保留图标、文件大小和时间。重名后可直接修正，Esc 取消并回到原行。
- **恢复操作**　移出两项后点击「撤销移出」，两项回到原位置。收起提示后仍可从更多操作撤销。演示只改内存样本。
- **排序**　点击列标题依次升序、降序、恢复原序。短列表支持拖动、键盘和上移下移按钮。

## 接入现有工程

在 Skill 目录运行 `node scripts/serein.mjs components --project "<工程目录>" --json`。离线索引收录 17 个用途，分别报告组件与可复制示例的适用版本。旧项目需要批量操作时，先核对已有 DataGrid 的勾选集合。项目升级由使用者决定，保留原宿主与业务入口。

[组件索引与示例](https://github.com/Leon0555/Serein/blob/v2.2.0/docs/browse.md) · [使用与升级](https://github.com/Leon0555/Serein/blob/v2.2.0/docs/reuse.md)
