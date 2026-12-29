# 维护与交付

`<tool>` 指安装目录中的 `scripts/serein.mjs`。新项目锁定生成时的版本。不要将私有归档、仓库凭据或开发机路径写进公开产物。

图表属于[可选能力](monitoring.md)。`inspect` 显示 `"charts": true` 时，升级和回退会同时切换图表依赖。没有该标记的工程继续使用原有依赖。不可单独改写该标记、文件校验值或版本号。

## Rust 原生工程

看到根目录的 `serein.lock` 时，按[原生版本维护](native.md#升级和回退)操作。它通过 Cargo 锁定 Rust 库。Tauri 是另一类工程，按下文操作。

## React、Electron 与 Tauri 升级或回退

1. 先看工作树与现有定制，执行 `node "<tool>" inspect .` 和 `node "<tool>" version`。应用版本、框架版本和导出格式独立维护。检查目标版本的兼容性后再升级。安装新版 Skill 不会替已有应用升级。
2. 在使用者的项目根目录执行 `node "<tool>" upgrade .`。它替换五个桌面基础包或四个网页基础包的引用。启用图表时会额外切换一个包。工具保留先前归档，记录上一次切换的依赖快照。从 1.0.0 升级时，同时更新未改动的 `vite.config.mjs` 和桌面端 `tools/portable.mjs`，补入两项打包开发依赖。若看到 `Preserved customized build`，对照技能内对应的 `assets/desktop` 或 `assets/react` 手工合并提示的文件及所需依赖。未合并前，自定义脚本可能沿用旧的图标或许可处理。工具不合并新模板里的业务文件。切换前可另存源码快照。
3. 执行 `pnpm install --frozen-lockfile` 和 `pnpm build`，检查关键操作与旧偏好。依赖锁失配时先查原因。工具保留额外的常规 npm 依赖，必要时在独立目录离线解析它们。定制的工作区策略、本地路径依赖和不兼容的框架版本需要单独迁移。
4. 需要退回刚才的版本时执行 `node "<tool>" rollback .`，再冻结安装、构建和验证。恢复依赖清单、锁文件及本次升级变更的原版构建文件，不处理业务数据。升级后若依赖清单被手工改动，先比较 `.serein/rollback.json` 中的记录，避免丢失改动。该目录仅保存本地还原点，不随成品分发。

从早期版本升级时，请按来源保留旧文件的原有许可。升级只替换套件依赖和适用的构建脚本。对外分发前，核对成品中是否包含新版组件的 Apache 2.0 许可副本和第三方声明。若旧项目缺少许可副本，可从套件目录的 `LICENSE.md` 取得，随成品以 `SEREIN-LICENSE.md` 提供，不要覆盖已有许可。

## 运行和交付

- Tauri 模板请使用 [Rust 构建和维护说明](tauri.md)。切换套件版本保留原宿主与原生业务文件。
- Electron 桌面模板用 `pnpm start` 打开，首次需要 Electron 运行时。本机备齐锁文件所需的包和仓库元数据时可用 `pnpm install --offline --frozen-lockfile`。第一次构建通常需要联网下载公共依赖和 Electron 运行时。不同磁盘可能使用不同 pnpm 存储，测试时可用 `--store-dir` 显式指定现有存储。已知 Electron 下载缓存可在当前进程设置 `electron_config_cache`，保留完整性验证。不要把本机路径提交到项目。
- 桌面测试使用临时数据目录，可在项目里执行 `pnpm exec electron --user-data-dir="<临时目录>" .`。关闭测试窗口，保留用户正在使用的实例。
- Electron 的 Windows x64 版本用 `pnpm portable` 生成 `release/` 下的完整目录。移动整个目录，在仓库外直接运行项目同名的 exe。它包含 Electron、构建结果、所需的主进程代码与第三方声明，不需要 Node、pnpm 或私库登录。目录同名时先保留旧版或调高应用版本。自 1.0.1 起，exe 使用 `public/app.png` 生成多尺寸图标，产品名、说明和版本来自 `package.json` 的 `productName`、`description` 和 `version`。每段版本号需在 0 至 65535 之间。当前未提供安装向导、代码签名或 macOS 验收。
- 升级依赖后逐项核对版本及许可。当前套件随附 Apache 2.0 和品牌说明。分发时保留适用的声明，核对旧模板、业务代码和第三方材料的许可。维护者政策不增加 Apache 2.0 的许可条件。
