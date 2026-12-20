# Serein Atelier 0.1.0 · 体验记录

[打开说明](../../README.md)　·　[左上角对照](compare.html)　·　[品牌资源](../brand/README.md)

在 Windows 11 x64 的真实窗口里体验。默认尺寸为 1200 × 800，最小尺寸通常为 900 × 600。预览截图保留外框和系统窗口按钮，使用统一纯色背景，便于比较边缘。

| 外框 | 在本机观察到的结果 |
| --- | --- |
| [系统原生](shadow/radius-native.png) | 小圆角，保留系统阴影。 |
| [16 px](shadow/radius-16.png) · [18 px](shadow/radius-18.png) · [20 px](shadow/radius-20.png) | 默认 18 px。三档圆角均有柔和投影，保留边缘缩放，投影随明暗模式变化。 |

## 窗口投影

[浅色工作台](shadow/atelier.png)　·　[深色工作台](shadow/evening.png)　·　[窄窗口](shadow/mini.png)　·　[原有无投影截图](atelier.png)

- **进程与焦点**　普通窗口运行时，实测一个网页渲染进程、一个网页内容实例。投影使用一个额外的透明原生窗口和八块图像，仍占用窗口和位图资源。它不接收焦点，鼠标可以穿过。切到系统原生时，投影窗口已释放。
- **移动与退出**　程序连续改变位置和大小 36 次，投影四边在允许的边界取整范围内跟随，复用同一窗口。最小化、最大化和隐藏时收起，恢复时重现。独立测试中关闭主窗口后进程以 0 退出。
- **缩放**　本机为 100%。另用独立 Electron 进程模拟 [125%](shadow/scaled-125.png) 和 [150%](shadow/scaled-150.png)，并复查[奇数尺寸 125%](shadow/odd-125.png) 与[奇数尺寸 150%](shadow/odd-150.png) 的边缘衔接。未修改系统缩放。
- **模拟检查**　在一次性实例中模拟贴靠状态，确认投影收起和恢复。用测试替身模拟绘制失败，确认圆角、切页和弹窗仍可用。切到系统原生后再选 18 px，可重新生成投影。

## 本机检查

- **构建和自动化**　TypeScript 与 Vite 构建通过。Node 测试报告共 17 项通过，包含 Electron 交互、窗口几何和投影拼接检查。每次运行使用独立用户目录。Astryx 的本地脚本块约 848 kB，构建有体积提示。
- **工作台**　[浅色](shadow/atelier.png)、[深色](shadow/evening.png)、五套配色、跟随系统和减少动态效果。密度、卡片与按钮半径、阴影变化均检查到预览组件。检查了快速导航与明暗切换。
- **预设**　[浅色弹窗](shadow/preset.png)与[深色弹窗](shadow/overlay.png)覆盖整个内容区。测试 Tab 焦点循环、Esc 关闭、焦点恢复、重名保护、删除撤销和应用重启后的偏好。
- **控件与动效**　[组件库](library.png)操作了真实按钮、表单和对话框。[动效实验室](motion.png)核验了播放、位移和重置。尚无跨设备帧率结论。
- **导出**　用测试替身给出保存路径并模拟取消，写入临时文件后读回 CSS 和 JSON。剪贴板核对了真实的可写和拒绝读取状态，用替身接收复制内容，保留个人剪贴板原有内容。未手动操作系统保存对话框。
- **窗口和托盘**　检测到 Windows 标题栏、最小化、最大化、关闭、左边缘缩放命中区及大、小窗口图标句柄。托盘开启后 Windows 返回有效图标区域，切页后仍在，关闭后已释放。托盘默认关闭，按系统任务栏明暗取单色图标。
- **尺寸**　检查了 [900 × 600](shadow/mini.png) 下侧栏自动折叠。此前通过测试窗口定向发送标题栏双击消息，验证最大化和还原。
- **尚待体验**　真实鼠标拖动贴靠、多显示器间拖动、任务栏固定快捷方式以及 macOS 仍待验证。动效手感待确认，当前仅供本地体验。

窗口区域参考 [Electron BaseWindow](https://www.electronjs.org/docs/latest/api/base-window#winsetshaperects-windows-linux-experimental)，托盘明暗参考 [Electron nativeTheme](https://www.electronjs.org/docs/latest/api/native-theme#nativethemeshouldusedarkcolorsforsystemintegratedui-macos-windows-readonly)。

<details>
<summary>五套主题的风景插画来源与生成说明</summary>

[原始插画](../../apps/atelier/assets/landscapes.png)由图像生成工具按下列描述绘制，界面直接定位同一张图中的五个场景。应用截图均取自运行中的窗口。

```text
A single, coordinated theme swatch atlas as one clean borderless vertical illustration, portrait 2:3 ratio, five exactly equal-height PANORAMIC horizontal landscape bands stacked edge-to-edge from top to bottom. No typography, no letters, no icons, no frames, no gutters, no labels, no rounded corners, no borders anywhere. Five quiet scenes as one beautiful print for a designer's palette. Each distinct band occupies exactly 20 percent of canvas height, full-bleed across entire width, with perfectly straight transitions at 20%, 40%, 60%, 80%. The artwork will be used as a native desktop UI texture. Make each panoramic strip striking and legible at a small scale, important features inside middle 52 percent of the WIDTH, composed with generous sky and graphic silhouettes. Each is a refined minimal travel illustration with cinematic landscape composition, simplified flat graphic shapes, luminous depth, subtle paper grain, cool atmospheric haze and a whisper of soft gouache. No photos, no buildings or people, no harsh outlines, no busy decorative details. Elegant Japanese-inspired modern landscape print series.
Top 0–20%: warm apricot, vivid burnt-orange and salmon sunset glowing over rolling terracotta layered mountain ridges framing a reflective winding golden inlet. A single soft, bright pale cream sun disk just left of center, two tiny swooping birds.
Second 20–40%: distinctly rich ocean blue and soft sky blue sunlit Pacific coast, streaks of high soft ivory clouds in a spacious pale-blue sky, cobalt headlands silhouetted at right, small white sailboat slightly left of center and a few horizontal brush strokes of sunlit foam reflecting light.
Third 40–60%: luminous misty turquoise, cool teal and pine green evergreen forest, cypress pines framing a jade lake, paler turquoise mountain forms in mist, prominent silhouetted pine trees, no sun.
Fourth 60–80%: striking iris violet and soft lavender dusk field of purple iris flowers, layered lilac hills receding into soft pale peach sky, silhouetted few readable dark purple flower spikes and graceful leaves softly waving in foreground.
Bottom 80–100%: graphite midnight, dark navy and slate blue snowy mountain peaks under a clean deep night sky with a thin crescent moon just right of center and a few tiny twinkling stars.
Canvas must be entirely 5 even horizontal strips of art, edge to edge, no margins or white lines, each band EXACTLY the same height.
```
</details>
