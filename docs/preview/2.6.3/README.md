# Serein 2.6.3 · 界面主题与窗口布局

从 2.6.0 升级可同时获得 [2.6.1 可靠性修复](../2.6.1/README.md)和 [2.6.2 交互改进](../2.6.2/README.md)。

在 Atelier「工作台」或 Native「外观设置」选择主题，在「窗口外观」切换布局。

经典系列为落日（sunset）、海洋（ocean）、松石（turquoise）、鸢尾（iris）、夜幕（nocturne）和雾影（mist）。深邃系列为宝石（jade）、橙光（vermilion）、紫霭（lavender）和星海（stellar）。切换系列只浏览作品，选择具体主题才会生效。深邃系列始终使用深色侧栏，内容区独立响应明暗模式。雾影在浅色下使用雾灰侧栏，深色下使用哑光炭黑。

普通窗口使用 18px 外圆角，最大化时恢复直角。Native 的圆角随显示比例缩放，独立阴影不接收鼠标输入。Windows 高对比度模式沿用系统外框。

窗口布局、界面主题和明暗模式独立保存。普通设置仅提供布局，侧栏配色随主题变化。预览版旧侧栏按配色映射到新主题，保留布局、明暗和已有自定义色值。海洋和星海使用不同标识。旧预览的「子夜」迁移为「雾影」，原为深色或系统处于深色时保留炭黑效果。

| 布局 | React | Rust | 行为 |
|---|---|---|---|
| 悬浮侧栏 | floating | Floating | 侧栏四周留白，保留旧布局 |
| 沉浸侧栏 | flush | Flush | 侧栏贴边，选中项独立高亮 |
| 流动凹槽 | groove | Groove | 选中项与内容区相接，跟随导航，尊重减少动效 |
| 嵌入式内容区 | inset | Inset | 右侧及底边贴合，内容区三个 16px 平滑圆角，右下由宿主裁切 |

Atelier 与 Native 均使用一体化标题栏。悬浮侧栏四周留白，沉浸侧栏和流动凹槽延伸至顶边，嵌入式内容区的侧栏与顶部共用连续渐变。顶部空白区域可以拖动或双击。Native 在 Windows 高对比度下保留系统标题栏。

## 接入应用

从 @serein/layouts 导入 themedSidebar、restoreAppearance、SidebarOptions 和 SidebarLayout。用 restoreAppearance(saved.design, saved.sidebar) 迁移旧预览，用 themedSidebar(design.theme, savedLayout, dark) 计算显示样式。把样式传给 SidebarLayout 的 sidebar 及 SidebarOptions 的 value，打开 layoutOnly，只保存选择的 layout。引入 @serein/layouts/styles.css。开发者需要独立配色时可以直接传 SidebarStyle，配合 readSidebar 和不带 layoutOnly 的 SidebarOptions。

使用 SidebarStyle::themed(layout, prefs.theme, appearance.dark) 得到样式。每帧先用 surface.sync_with_sidebar 同步一体化标题栏，再用 Workspace::with_sidebar 绘制窗口。窗口外观页调用 layout_options，只持久化 layout。开发者仍可直接构造 SidebarStyle 和使用 sidebar_options。保留系统窗口装饰与缩放能力，Windows 高对比度自动使用原生标题栏。无侧栏应用沿用 surface.sync。
