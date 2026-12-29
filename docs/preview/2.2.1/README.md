# Serein 2.2.1 · 输入、反馈与恢复

这一版让输入焦点更清晰，让失败后的重试和误操作后的撤销更顺手，也让开发者更容易找到能直接复用的示例。

## 三个独立下载包

| 下载 | 使用方式 |
| --- | --- |
| [Serein Atelier · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.2.1/Serein-Atelier-2.2.1-win-x64.zip) | 解压后运行 `Atelier/Serein Atelier.exe`，试用组件与布局 |
| [Serein Native · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.2.1/Serein-Native-2.2.1-win-x64.zip) | 运行 `Native/Serein Native.exe`。新增的「项目记录」可单独运行 `Native/Basics.exe` |
| [通用 Agent Skill](https://github.com/Leon0555/Serein/releases/download/v2.2.1/Serein-Agent-Skill-2.2.1.zip) | 完整保留 `serein/` 目录，适用于 Electron、Web、Tauri 和 Rust 原生工程 |

## 本次更新

- **输入与焦点**　减少输入时重复的主题色描边，保留键盘焦点和错误提示。
- **反馈与恢复**　重试成功后清除旧错误。素材库支持在当前会话内逐批撤销移出，切换目录后也能确认恢复位置。
- **原生选择**　通过 Windows 辅助接口切换素材时保留其他勾选项。状态示例支持方向键切换，并能读出当前单选项。
- **复制示例**　在 Atelier 的「布局示例 → 素材库 → 使用示例」中切换 React 和 Rust，复制结果直接显示在按钮旁。
- **离线检索**　组件索引从 17 个用途扩充至 23 个。宽泛的查询会给出候选和适用边界。例如「文件上传」会指向本地文件选择，传输仍由应用负责。

## 在已有项目中使用

在解压后的 `serein/` 目录运行 `node scripts/serein.mjs components "搜索框" --project "<项目目录>"`。组件接口和完整示例分别标注适用版本。替换 Skill 不会自动升级已有项目。

[组件与示例](https://github.com/Leon0555/Serein/blob/v2.2.1/docs/browse.md) · [使用与升级](https://github.com/Leon0555/Serein/blob/v2.2.1/docs/reuse.md)
