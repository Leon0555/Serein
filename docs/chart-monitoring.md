# 实时监控与跨项目复用

在 Atelier 打开「布局示例 → 监控」。在 Serein Native 按 **Ctrl + 9** 或选择「实时监控」。原有「仪表盘」和[指标与趋势](chart-trends.md)仍然独立可用。

## 同一段时间的三种读法

1. 在自定义时间中填入 **14:00** 到 **14:14**。顶部显示 15,096 次请求、12,325 次完成，平均耗时 77 ms。完成率为 81.6%。
2. 用横条比较服务总量，取消堆叠后比较各端。打开「按服务」，文件同步的两端请求合计 6,093 次。环图按处理结果汇总，三项之和等于总请求量。
3. 切到「按时间」，14:09 的请求量是实测的 0，无法计算平均耗时。切到「趋势图」核对同一时刻。用「部分缺测」模拟数据丢失，走势会断开，缺测分钟不计入汇总。
4. 选择「加载失败」或「数据过期」，只显示保留的上次采样。重试或刷新后沿用之前的时间窗口。在有采样的历史窗口模拟「无数据」再恢复，时间选择也会保留。
5. 点击「恢复实时」回到最近的时间预设。演示时钟每 5 秒推进 1 分钟，直接追到最新采样，不补播暂停期间的动画。

## 交互和统计口径

- 移动指针查看类别，单击或按 Enter 固定。固定读数会暂停实时窗口。方向键逐项查看，Home 与 End 到达首尾。再点一次或按 Esc 释放当前读数。只有主动恢复实时才重启滚动窗口。
- 时间范围包含首尾分钟，自定义窗口在同一天内选择。样本为 UTC+8 的离线数据。切换图形、图例和明细分组不重算全局指标。
- [共享样本](../examples/fixtures/monitoring.json)按时间和服务 ID 匹配，每分钟使用完整采样。桌面端和网页端之和等于请求量。完成率用完成总数除以请求总数，平均耗时用累计耗时除以请求总数。分母为零时显示「—」。
- [React 实现](../apps/atelier/src/monitoring.tsx)使用 ECharts SVG。[Rust 原生实现](../native/gallery/src/monitoring.rs)使用 egui_plot 绘制趋势，egui Painter 绘制柱条和环形。两端的时间键、样本、单位和交互含义相同。

## 带到其他项目

在通用 Skill 根目录执行。使用 `desktop` 创建 Electron 工程，也可选 `react`、`tauri` 和 `native`。

```sh
node scripts/serein.mjs create ./my-monitor --target desktop --layout monitoring
node scripts/serein.mjs inspect ./my-monitor
node scripts/serein.mjs components "实时监控" --project ./my-monitor --json
```

图表按需引入。已启用的工程会显示 `"charts": true`，普通模板继续沿用已有依赖。升级和回退不会覆盖页面、示例数据或业务代码。各项用法见[组件索引](browse.md)和 [Skill 指南](../skills/serein/references/monitoring.md)。
