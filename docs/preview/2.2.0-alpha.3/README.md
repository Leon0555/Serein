# Serein 2.2.0-alpha.3 · 复用与交付

本批延续[编辑与恢复](../2.2.0-alpha.2/README.md)，重点是让下一个项目能选对组件、复制可运行的示例，并保留已有业务代码。Windows x64 本地预览，使用独立目录，保留已安装的 Skill。

## 最短试用路径

在独立记录示例中勾选「封面」和「封底」，点「归档所选」。只剩「正文」时点「撤销」，三条记录应恢复原顺序。打开「正文」行的更多菜单，选择「查看详情」，按 Esc 返回列表。日期范围可筛选这三条 2028 年 1 月 1 至 3 日的演示记录。选择附件只暂存路径，不读取或删除文件。

在 Atelier 的「布局示例 → 素材库」或 Serein Native 的「素材库」重复下列操作。

1. 选中第一项，按住 Shift 点第三项，按住 Ctrl 点第二项。
2. 核对「已选 2 项」，选中的应是「角标.png」与「落霞.svg」。可批量移出，不能批量重命名。
3. 移出后「旧字标.svg」仍在，点「撤销移出」恢复原顺序。只改内存样本。

## 让项目选用合适的接口

[用途索引](../../browse.md)补录数据表格、详情抽屉、日期范围、确认、撤销、文件选择。共 17 项。以下命令在预览版 `serein` 目录中运行，查询不会更改工程。

```powershell
node scripts/serein.mjs components 数据表格 --target native
node scripts/serein.mjs components 数据表格 --project "<已有工程>" --json
node scripts/serein.mjs components 批量操作 --project "<已有工程>" --json
```

- 查看 `componentStatus` 决定能否复用当前接口，单独查看 `exampleStatus` 判断是否适合复制整份示例。2.1.0 的表格可复用勾选集合做归档。新版页内范围选择及工具栏需主动升级。查不到工程版本时先核对，禁止自动改版本。
- `example` 相对于套件根目录。多个用途可指向同一文件。React 将 `records.tsx` 默认导出放到现有 SereinProvider 内。Rust 将 `records.rs` 放入空闲的 `src/bin/records.rs`，运行 `cargo run --bin records`。不要覆盖业务入口。
- 仓库维护者可以在构建本版 Skill 后运行 `node tests/kit/upgrade-assets.mjs "<2.1.0 套件>/scripts/serein.mjs"`。脚本只在临时新建的四种样本工程上验证查询、升级与回退。并未测试所有外部工程的定制依赖。

## 验证边界

[四端查询](../../../tests/kit/assets.test.mjs)检查项目锁定、示例链接和查询无写入。[独立工程测试](../../../tests/kit/examples.mjs)在 Edge、Electron 及带模拟窗口接口的 Tauri 前端检查素材选择、移出与撤销，另在 Web 中运行复制的记录示例。[原生测试](../../../tests/kit/cargo.mjs)在独立 Cargo 工程构建两个入口。Windows 桌面实测另用 UI Automation 检查 Native 和记录示例。

[失败恢复](../../../apps/atelier/test/selection.test.mjs)用拒绝剪贴板写入模拟复制失败，验证保留选择。本轮没有验证真实 Tauri 宿主、系统中文输入法完整选词流程或独立智能体盲测。
