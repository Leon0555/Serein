# Serein 2.6.0 · 跨项目复用与版本维护

这轮从另一个项目出发。接手旧工程，先确认现有能力。要换品牌时，保留原来的应用身份。需要更新组件库时，先看变更文件和回退条件。

[复用指南](../../reuse.md)　·　[维护说明](../../../skills/serein/references/maintenance.md)　·　[原生图标](../../../skills/serein/references/native.md#窗口与应用图标)

## 在自己的项目中试用

下面的示例使用 PowerShell。把 `$tool` 指向 2.6.0 套件的 `serein/scripts/serein.mjs`。测试旧版本时对已生成的独立工程操作。查询、检查与预览都无需安装依赖。

### 1　已有接口能不能用

在由 2.5.0 生成的 Rust 原生工程中运行以下命令。

~~~powershell
node "$tool" components "分段控制器" --project . --brief
node "$tool" components "分段设置行" --project . --brief
~~~

`segments` 可用。`segment_row` 从 2.5.1 开始提供。若不想升级，可在标题下方用 `segments` 排列选项。当前项目缺少可选图表包时，图表显示为可选。未知版本需要核对，不能据此断言缺少接口。接口可用与完整示例可用是两个独立判断。

### 2　换品牌后还是原来的应用吗

~~~powershell
node "$tool" brand .
node "$tool" brand . --name "清川" --theme ocean --icon "./logo.png" --dry-run
~~~

预检会列出准备同步的文件。确认后去掉 `--dry-run`，重新构建。显示名称、初始配色和图标应更新。已有用户的主题设置、清单与数据目录保持原样。多窗口 Tauri 工程只同步主窗口标题。2.6.0 新建的原生工程从同一张 PNG 生成窗口与 Windows EXE 图标。

### 3　能否升级和回退

~~~powershell
node "$tool" inspect .
node "$tool" upgrade . --dry-run --json
~~~

确认预览中的版本、宿主、依赖、文件和回退条件。仅在独立测试工程执行下面的切换。实际项目请先备份并取得授权。

~~~powershell
node "$tool" upgrade .
node "$tool" rollback . --dry-run
node "$tool" rollback .
node "$tool" inspect .
~~~

每次切换后按宿主重新构建。回退后版本应还原，应用名称和后续业务修改仍在。若升级后手工修改受管依赖，回退预检会停止并指出具体冲突。保留旧依赖和 `.serein/` 中的最近一次记录。

## 验证记录

以下是独立工程的本地验证结果。Windows x64 的 MSVC 构建与测试见 [Windows checks](https://github.com/Leon0555/Serein/actions/workflows/windows.yml) 和 [Serein Native](https://github.com/Leon0555/Serein/actions/workflows/native.yml)。

| 覆盖范围 | 结果 |
| --- | --- |
| 2.4.0、2.5.0、2.5.1 套件 | 在四种宿主核对分段选项、设置示例，复核 Rust 原生新增接口的版本边界 |
| 四种宿主的素材库与监控项目 | 八个独立项目从 2.5.1 升至 2.6.0，再回到 2.5.1。两次预检均未改写项目，回退保留后续业务编辑 |
| Electron 和 React Web | 实际运行清单，编辑、撤销、切换偏好，更名后重新构建并回退。清单、界面语言、主题、明暗与密度保留 |
| Tauri | 构建 React 前端，核对图标、标题、应用标识和依赖回退 |
| Rust 原生 | Windows x64 GNU 实编旧工程升级与回退。新模板核对 Windows 图标资源、窗口标题、切换明暗与重新打开 |
| 失败恢复 | 同名归档冲突和依赖被改时停止。测试子进程模拟锁文件无法替换，原文件及既有恢复点保留 |

本轮沿用四种模板。旧应用的业务入口由各项目维护，变更框架版本不会自动合并新模板功能。预检覆盖已知依赖与文件约束，不能替代应用自身的构建、运行和业务测试。
