# 指标与趋势 · 组件与操作

在 Atelier 打开「布局示例 → 趋势」，或在 Serein Native 按 **Ctrl+8** 进入「指标与趋势」。两端读取同一份 [24 分钟的本地样本](../examples/fixtures/requests.json)。

指标区默认显示最新值。想快速看一个时刻，把指针移到曲线上就能读数。想细看当时的请求量、变化与目标达成率，点击固定该时刻。图表中的位置始终对应原始采样。

| 操作 | 结果 |
| --- | --- |
| 移动指针，或聚焦图表后按方向键 | 显示时间和各条可见曲线的数值。Home 和 End 跳到首尾。顶部保持最新值 |
| 单击或按 Enter、空格键 | 固定所选时刻，顶部同步更新。用方向键逐点查看，指针移动不会改变固定值 |
| 再次单击该点，按 Esc 或选择「取消固定」 | 顶部恢复最新值 |
| 点击「处理请求」或「同步请求」 | 隐藏或显示对应系列，至少保留一条。隐藏系列不改变汇总或纵轴范围 |
| 切换「面积」与「折线」 | 打开或关闭渐变填充，保留当前采样和显隐状态 |
| 打开「数据表」后按 Esc | 表格定位到固定时刻。返回图表时保留该时刻并恢复键盘焦点 |

## 数据如何解读

- **14:05** 的处理请求缺测，主线在这里断开，同步请求仍有 432 次/分。采样不完整时，目标达成率显示为「—」。
- **14:09** 的处理请求实测为 0，同步请求为 202 次/分。达成率为 202 ÷ 1,600，显示 12.6%。下一分钟的变化率不以零为分母。
- **14:23** 是最新时刻。两条曲线合计 1,502 次/分，目标达成率为 93.9%。进度环最多填满一圈，数值可以大于 100%。
- 颜色、线型和标记形状一起区分两条曲线。平滑曲线只用于绘制，缺测两侧各自结束。读数、变化率和表格都使用原始值。

## 组件接口

- React 的 [@serein/charts](../packages/charts/src/index.tsx) 提供 MetricCard、Sparkline、ProgressRing 和 TrendChart。在 SereinProvider 内导入 `@serein/charts/styles.css` 并使用 `sc-board` 包裹。传入 `summary` 启用联动指标，省略时使用独立图例。[Atelier 示例](../apps/atelier/src/trends.tsx) 按页面延迟加载 ECharts SVG。
- Rust 的 [serein-charts](../native/serein-charts/src/lib.rs) 提供 Metric、sparkline、progress_ring 和 Trend。宿主持有 Cursor。使用 `Trend::show_with_summary` 显示联动指标，或用 `Trend::show` 显示独立图例。[Native 示例](../native/gallery/src/trends.rs) 使用 egui_plot，核心库不引入绘图库。
- 数据为等间隔、按时间排列且键唯一的采样。两个系列各自使用稳定 ID，数组与时间键一一对应。数值须为非负有限数，缺测用 `null` 或 `None`，目标为正数。变化默认采用中性表达。独立指标可以按业务选择 `higher`、`lower` 或对应 Rust 枚举。
- [实时监控与跨项目复用](chart-monitoring.md)使用另一组服务样本，来自离线回放。
