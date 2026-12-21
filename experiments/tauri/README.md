# Serein Atelier · Tauri 可行性实验

[实测结果](../../docs/preview/1.1.0-tauri/README.md)　·　[体验说明](EXPERIENCE.md)　·　[版本路线](../../docs/roadmap.md)

**1.0.x 已冻结在 v1.0.1。** 本目录只验证 Windows 11 x64。根目录与各包的版本保持原值。不要用这份实验程序覆盖日用版、替换本机技能或向朋友分发。

## 实验方法

`prepare.mjs` 复制 Atelier 的生产构建，并记录原始文件的 SHA-256。它在副本的入口中加入桌面桥与标题栏样式，允许当前 WebView 调用本地 IPC。原组件、主题、布局、业务状态和 Vite 产物不变。两种宿主使用不同的用户数据目录。

| 边界 | 做法 |
| --- | --- |
| React 页面 | 使用既有 `window.serein` 接口。预览窗口没有保存文件和创建子窗口的权限。没有提供托盘接口的宿主会隐藏相关设置。 |
| Tauri | 本地打包页面。提供窗口操作、窗口状态、独立预览和受限的文本保存命令。未启用文件系统、启动外部应用或 HTTP 插件。 |
| 原生窗口 | WebView2 负责可见曲线，Windows GDI 保留抗锯齿边缘。另一个透明且不接收鼠标的 Win32 窗口绘制阴影，没有额外的 WebView。 |
| 实验边界 | 只有工作台验证。还没有独立的 `@serein/tauri` 包、Tauri 项目模板、升级脚本或正式的发行包。 |

## 在 Windows 重建

按 [Tauri Windows 先决条件](https://v2.tauri.app/start/prerequisites/) 准备 WebView2、Rust MSVC 和 C++ 构建工具。构建机使用 Node 24、仓库锁定的 pnpm、Rust 1.100.1。所有命令从本仓库根目录运行。只体验时无须安装编译工具。

```powershell
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @serein/atelier build
node experiments/tauri/prepare.mjs
Push-Location experiments/tauri/src-tauri
try {
    cargo test --release --locked
    if ($LASTEXITCODE) { throw 'Rust test failed' }
    cargo build --release --locked
} finally {
    Pop-Location
}
```

生成的程序位于 `experiments/tauri/src-tauri/target/release/serein-tauri-lab.exe`。私有实验分支的[构建工作流](../../.github/workflows/tauri-lab.yml)使用相同的锁文件。构建产物保留两天，不创建 Release。

## 复核

需要 PowerShell 7 和可见的 Windows 桌面。请用临时输出文件夹，避免复用日常配置。窗口测试使用当前显示器，原生截图脚本按 1200 × 800、100% 缩放设计。若其他窗口遮挡，图像采集会中止。以下示例使用本机已有的 1.0.1 便携目录作为对照。

```powershell
$e = (Resolve-Path 'release/1.0.1/Atelier/Serein Atelier.exe').Path
$t = (Resolve-Path 'experiments/tauri/src-tauri/target/release/serein-tauri-lab.exe').Path
$check = 'experiments/tauri/check'
$out = Join-Path '.cache' ('compare-' + [guid]::NewGuid().ToString('N'))
foreach ($kind in 'electron','tauri') {
    $exe = if ($kind -eq 'electron') { $e } else { $t }
    foreach ($task in 'ui','export','capture') {
        node "$check/$task.mjs" $kind $exe "$out/$kind"
        if ($LASTEXITCODE) { throw "$kind $task failed" }
    }
}
node "$check/visual.mjs" "$out/electron" "$out/tauri"
& "$check/measure.ps1" -Electron $e -Tauri $t -Output $out -Rounds 4 -Restores 2
node "$check/summary.mjs" "$out/measurements.json"
```

`ui.mjs`、`export.mjs` 和 `capture.mjs` 只对独立测试进程建立调试会话。导出验证仅操作该测试进程的保存窗口，读回新建临时目录中的 CSS 和 JSON。资源测量使用正常启动的程序，不连接调试工具。程序退出后，各次实验的临时配置仍在测试输出目录中，勿将其提交到仓库。
