# Serein Atelier · 落霞

[完整品牌提案](concepts/A1-Sunset.png)　·　[配色对照](concepts/A1-Evening.png)　·　[应用资源](../../apps/atelier/assets/brand/)

**主标志采用 A1 细雨造型与「落霞」配色。** 左上角的杏金经过珊瑚红，过渡到右下角的深紫。三滴雨的长度、角度和间距沿用 A1。保留[暮霭](concepts/A1-Twilight.png)供设计回顾。

![三滴雨的落霞色图标与单色托盘图标在浅色、深色背景下的对照](atelier-sizes.png)

预览各列从左至右为 16、20、24、32、40、48、64 像素。上下两组分别使用明暗背景，每组第一行是应用图标，第二行是托盘图标。这是资源预览，实际任务栏效果在 Electron 接入后检查。

请先阅读[品牌使用说明](../../TRADEMARKS.md)。以下路径供维护本项目及识别官方资源时使用。

## 资产的使用

| 场景 | 使用的文件 |
| --- | --- |
| 标志与应用名称组合 | [彩色标志](../../apps/atelier/assets/brand/mark.svg) 与文字 Serein Atelier。需要单色时使用[深色](../../apps/atelier/assets/brand/mark-ink.svg)或[白色](../../apps/atelier/assets/brand/mark-white.svg) |
| 窗口、应用与安装图标 | [SVG 母版](../../apps/atelier/assets/brand/app.svg) · [1024 px PNG](../../apps/atelier/assets/brand/app.png) · [Windows 多尺寸 ICO](../../apps/atelier/assets/brand/app.ico) |
| 浅色任务栏 | [深色托盘图标](../../apps/atelier/assets/brand/tray-ink.ico) |
| 深色任务栏 | [白色托盘图标](../../apps/atelier/assets/brand/tray-white.ico) |

界面默认使用「落日」，明暗跟随系统。切换「落日、海洋、松石、鸢尾、夜幕」时保持品牌配色。托盘按任务栏背景选取单色版本，避免随应用主题变化。

这些资源归 Atelier 使用。框架组件和启动模板由各自的应用传入品牌资源。开发时引用应用目录里的文件，保留提案用于视觉比对。
