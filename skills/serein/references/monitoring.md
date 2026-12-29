# 图表与监控

## 从需求选入口

| 任务 | 使用方式 |
| --- | --- |
| 给一个指标显示变化 | 指标卡、迷你趋势或进度环 |
| 查看两个系列随时间的变化 | 趋势图的折线或面积模式 |
| 比较服务的总量和来源 | 柱状图的横条、竖柱、分组或堆叠 |
| 在三个互斥结果中查看占比 | 环图，使用计数作为输入 |
| 让图表和事件共用时间窗口 | 时间范围和 `monitoring` 模板 |
| 管理任务完成度，无需图表包 | 继续用 `dashboard` 布局 |

在解压的 Skill 根目录运行以下命令。目标目录必须为空或不存在。

```sh
node scripts/serein.mjs components "实时监控" --target native --json
node scripts/serein.mjs create ./my-monitor --target native --layout monitoring
node scripts/serein.mjs inspect ./my-monitor
node scripts/serein.mjs components "柱状图" --project ./my-monitor --json
```

`--target` 也可选 `desktop`、`tauri` 和 `react`。查看工具包的组件能力用 `--target`，判断已有工程能否复制示例用 `--project`。只有后者会核对实际依赖。已启用的工程在 `inspect` 中显示 `"charts": true`。未启用的项目用 `components` 查询图表时会得到 `optional`。保留现有工程，先用空目录试用模板。

## 复制用法

- React 系列用 `@serein/charts` 和 `@serein/charts/styles.css`。在 `SereinProvider` 内使用 `sc-board` 包裹内容。示例文件为 `assets/library/charts.tsx`，使用默认导出。构建时保留 Vite 生成的 `THIRD-PARTY.md` 及 ECharts 附加声明。
- 原生 Rust 用 `serein-charts`，保留原有 egui 窗口。可将 `assets/library/charts.rs` 复制为 `src/bin/charts.rs`，运行 `cargo run --locked --bin charts`。增加第二个程序后，运行原应用需用 `--bin` 指定原包名。
- 完整的页面在生成工程的 `src` 内。将它接入真实业务前，用实际的时区、数据源、更新时间和重试逻辑替换离线演示。演示样本不能作为在线服务状态。

## 统一读数

同一个窗口内，先用时间键对齐，再按稳定的服务 ID 汇总。时间范围包含首尾分钟。每个系列的数值应为有限、非负数，缺测用 `null` 或 `None`，实测零值保留为 0。完成率使用完成总量除以请求总量。平均耗时使用累计耗时除以请求总量。分母为零时显示破折号。

示例中的服务来源分为桌面端和网页端，结果分为已完成、排队中、失败。只在匹配的服务都齐全时计入该分钟。部分缺测显示缺失分钟数，全部缺测使用空状态。切换图例不改变全局统计。暂停保留窗口，恢复实时直接跳到最新分钟。出错时标出旧数据，保留时间选择和重试入口。

升级前按[维护说明](maintenance.md)检查目标和版本。升级保持宿主与图表选项，不写入项目的业务入口、样例数据或页面文件。
