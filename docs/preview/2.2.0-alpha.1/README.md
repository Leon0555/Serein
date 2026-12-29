# Serein 2.2.0-alpha.1 · 选择与操作

Windows x64 本地开发预览。Atelier 打开「布局示例 → 素材库」，Serein Native 打开「素材库」。使用内置样本，复制名称会写入剪贴板。不会扫描或修改磁盘中的文件。

## 用同一个任务验收两端

1. 在「品牌」单击角标.png，按住 Shift 单击落霞.svg，再按住 Ctrl 单击旧字标.svg。应剩角标.png、落霞.svg 两项。调整到 900 像素宽，第一行位置应不变。
2. 右击任一已选项仍有两项，按 Esc 关闭菜单。右击旧字标.svg 应只选中它。试用「更多操作 → 全选本页」，选择限当前页。
3. 在文件行用方向键移动焦点，空格增减，Shift+F10 打开菜单。关闭菜单后仍可操作原行。文件行的 Ctrl+A 不占用时间输入框的全选快捷键。
4. 切页、提交不同筛选或切目录后核对没有原选择。取消选择后核对各行状态，不能只看按钮或临时提示。

## A · 开发可用性

在预览 Skill 目录查询，保留本机稳定版。先识别工程，再查当前可用接口。

```sh
node scripts/serein.mjs inspect "<工程目录>"
node scripts/serein.mjs components "批量操作" --project "<工程目录>" --json
node scripts/serein.mjs components "上下文菜单" --target native
```

2.1.0 的 React 和原生样本均保留六项原有组件，新增三项及新版完整示例显示需要升级。对现有 DataGrid，优先沿用已有勾选和行操作。见[示例与版本说明](../../browse.md)。

## B · 操作可用性

- [Atelier 验证](../../../apps/atelier/test/selection.test.mjs)按名称与 pressed 状态识别文件，核对复制内容和拒绝写入后的选择。使用模拟剪贴板。
- [原生验证](../../../native/gallery/src/tests/assets.rs)覆盖 AccessKit、鼠标和键盘。复制检查 egui 输出的文件名及顺序，不宣称系统剪贴板已写入。
- Windows UI Automation 在打包的 Native 中按 CheckBox 名称选中第一项，通过菜单全选后聚焦中间项并按空格，读回 On、Off、On。取消选择后均为 Off。900 像素宽时选择前后首行顶部一致。

生成的 Web 和 Electron 页面已构建并回归，Tauri 使用模拟窗口桥。Rust 原生素材模板和单独示例均已独立编译。独立智能体在全新会话中完成开发及操作的能力、真实 Tauri 窗口和 Windows CI 尚未验证。

下一批覆盖就地改名、批量移出与撤销、短列表排序和错误恢复。
