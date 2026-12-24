# Serein 1.1.0 · Windows 桌面验收

[返回首页](../../../README.md)　·　[Tauri 使用指南](../../../skills/serein/references/tauri.md)　·　[路线图](../../roadmap.md)

**开发预览**　[构建记录](https://github.com/Leon0555/Serein/actions/runs/51538393974) 对应 [a100bb3](https://github.com/Leon0555/Serein/commit/a100bb34b820ed915337e9e81d7a7ba657cc7972)。正式发布版本仍以 [Releases](https://github.com/Leon0555/Serein/releases) 为准。

## 本轮验证

| 入口 | 实际操作 | 结果 |
| --- | --- | --- |
| 通用 Skill | 解压后创建、检查 Electron、Tauri 和网页项目 | 通过。默认桌面宿主仍是 Electron，错误的宿主声明会被拒绝 |
| Rust 构建 | 在 Windows CI 用 Skill 创建 Lumen，冻结安装依赖、编译 x64 EXE、执行 Rust 测试 | 通过。原生测试覆盖托盘关闭策略、四角裁剪和投影 |
| Windows 11 x64 | 用独立配置启动上述 EXE，读取 Rust 应用标识和版本，尝试无效的窗口操作 | 通过。无效请求被拒绝 |
| 窗口和托盘 | 最大化与还原、缩放、最小化、收至托盘、再次运行同一 EXE | 通过。原窗口和投影一起恢复，第二个进程退出 |
| 退出后重开 | 添加事项、切换到海洋主题、浅色与紧凑密度，调整为 1024 × 700 | 通过。清单、偏好、窗口尺寸和托盘选择保留。停用托盘后可退出 |
| 旧项目 | Electron 和网页各从 1.0.0 升级至 1.1.0，再回退并重新运行 | 通过。业务代码、品牌、用户内容和偏好保留 |
| 已有 React 页面 | 在原页面单独接入三个界面包 | 通过。原操作有效，无桌面依赖 |

## 如何复验

在 Windows 11 x64 上使用 PowerShell 7，按[构建说明](../../backup.md)安装仓库依赖。将本次 CI 的 Lumen 示例解压到独立目录，然后运行以下命令。示例使用自己的应用标识与版本号 0.1.0。

```powershell
node tests/kit/tauri-win.mjs "<示例目录>/serein-lumen.exe"
```

测试只为本次启动的子进程指定临时 WebView2 数据目录和本地检查端口。窗口与投影的可见性由 [Windows 检查脚本](../../../tests/kit/lumen-window.ps1)读取。首次构建实测发现收至托盘后重新唤起会丢失投影，修复后已用相同操作复验。

## 边界

Tauri 是新目标，尚无已发布的上一版。另用本地测试套件模拟下一版，实际执行升级、冻结安装、前端构建和回退，核对 Rust 源码、Cargo 配置与锁文件、应用设置和图标。该试验覆盖套件切换，未用模拟版本编译 Rust。

本轮覆盖 Windows 11 x64。托盘恢复使用再次启动，未把不同系统托盘布局纳入检查。Atelier 仍由 Electron 承载。Rust 原生 GUI 与跨技术栈设计系统列入后续规划。
