# Serein 1.1.0 · Windows 桌面验收

[返回首页](../../../README.md)　·　[Tauri 使用指南](../../../skills/serein/references/tauri.md)　·　[路线图](../../roadmap.md)

**[下载 1.1.0](https://github.com/Leon0555/Serein/releases/tag/v1.1.0)**　·　[验收构建 93ff1e9](https://github.com/Leon0555/Serein/commit/93ff1e94f3d5db6dc6be23413461c33c206011af)　·　[Windows 检查记录](https://github.com/Leon0555/Serein/actions/runs/51554566612)

## 本轮验证

| 入口 | 实际操作 | 结果 |
| --- | --- | --- |
| 通用 Skill | 解压后创建、检查 Electron、Tauri 和网页项目 | 通过。默认桌面宿主仍是 Electron，错误的宿主声明会被拒绝 |
| Rust 构建 | 在 Windows CI 用 Skill 创建 Lumen，冻结安装依赖、编译 x64 EXE、执行 Rust 测试 | 通过。原生测试覆盖托盘关闭策略、四角裁剪和投影 |
| Windows 11 x64 | 用独立配置启动上述 EXE，读取 Rust 应用标识和版本，尝试无效的窗口操作 | 通过。无效请求被拒绝 |
| 标题栏 | 检查三个窗口按钮和相邻拖动区，测试关闭键悬停与移开 | 通过。深色模式下真实鼠标悬停约 2 秒，282 个采样帧均保持红底白叉。浅色和最大化状态也已复验 |
| 窗口和托盘 | 最大化与还原、缩放、最小化、收至托盘、再次运行同一 EXE | 通过。原窗口和投影一起恢复，第二个进程退出 |
| 退出后重开 | 添加事项、切换到海洋主题、浅色与紧凑密度，调整为 1024 × 700 | 通过。清单、偏好、窗口尺寸和托盘选择保留。停用托盘后可退出 |
| 旧项目 | Electron 和网页各从 1.0.0 升级至 1.1.0，再回退并重新运行 | 通过。业务代码、品牌、用户内容和偏好保留 |
| 已有 React 页面 | 在原页面单独接入三个界面包 | 通过。原操作有效，无桌面依赖 |

## 如何复验

Lumen 是测试用的独立项目，可用发布版模板生成。在 Windows 11 x64 上使用 PowerShell 7，按[构建说明](../../backup.md)安装依赖并生成套件，准备好 [Tauri 工具链](../../../skills/serein/references/tauri.md)。从仓库根目录运行下列命令，保留示例的应用标识、名称和版本号 0.1.0。测试前请退出已有的 Lumen 实例。

```powershell
pnpm serein create ../Lumen --target tauri --name Lumen --id serein-lumen --tray
pnpm --dir ../Lumen install --frozen-lockfile
pnpm --dir ../Lumen portable
node tests/kit/tauri-win.mjs "../Lumen/release/serein-lumen-0.1.0-win-x64/serein-lumen.exe"
```

测试只为本次启动的子进程指定临时 WebView2 数据目录和本地检查端口。[Windows 检查脚本](../../../tests/kit/lumen-window.ps1)读取窗口与投影的可见性，并确认按钮不会被识别为拖动区。颜色采样为单独的实机检查。首次构建实测发现收至托盘后重新唤起会丢失投影，修复后已用相同操作复验。

## 边界

Tauri 是新目标，尚无已发布的上一版。另用本地测试套件模拟下一版，实际执行升级、冻结安装、前端构建和回退，核对 Rust 源码、Cargo 配置与锁文件、应用设置和图标。该试验覆盖套件切换，未用模拟版本编译 Rust。

本轮覆盖 Windows 11 x64。托盘恢复使用再次启动，未把不同系统托盘布局纳入检查。Atelier 仍由 Electron 承载。Rust 原生 GUI 与跨技术栈设计系统列入后续规划。
