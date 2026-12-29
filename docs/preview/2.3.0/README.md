# Serein 2.3.0 · 指标、趋势与实时监控

从一个指标的升降，到一段时间里各项服务的表现，Serein 2.3.0 让 React 和 Rust 原生应用用同一套方式查看数据。选定时间范围，图表和明细会一起更新。读到一个值得细看的数值时，可以固定它，再回到表格核对。

## 三个独立下载包

| 下载 | 从这里开始 |
| --- | --- |
| [Serein Atelier · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.3.0/Serein-Atelier-2.3.0-win-x64.zip) | 解压运行 `Atelier/Serein Atelier.exe`，打开「布局示例 → 趋势」或「监控」 |
| [Serein Native · Windows x64](https://github.com/Leon0555/Serein/releases/download/v2.3.0/Serein-Native-2.3.0-win-x64.zip) | 解压运行 `Native/Serein Native.exe`，按 `Ctrl + 8` 查看趋势，按 `Ctrl + 9` 进入监控 |
| [通用 Agent Skill](https://github.com/Leon0555/Serein/releases/download/v2.3.0/Serein-Agent-Skill-2.3.0.zip) | 完整解压 `serein/`，为 Electron、Web、Tauri 和 Rust 原生项目创建模板、查找组件和管理版本 |

![Serein Atelier 深色模式下的监控页，查看四项服务的请求量与处理结果](monitoring.png)

## 这一版可以做什么

- **看趋势**　用指标卡、迷你趋势和进度环呈现概况。折线和面积图支持键盘逐点读数、固定时刻、切换图例与查看数据表。
- **做比较**　切换横条、竖柱、分组和堆叠，比较不同服务的请求量。环图展示已完成、排队中和失败的占比。
- **核对明细**　预设或自定义时间范围，按时间或按服务查看同一组数据。缺测处保留空缺，零值如实显示。加载失败时标明上次采样，重试后保留所选时段。
- **键盘与焦点**　用按钮排序后可以直接切到手柄，继续用方向键移动条目。表单选择「继续编辑」后，刚选中的输入框会保留焦点。
- **在新项目里复用**　通用 Skill 增加 7 个图表用途，离线索引现有 30 个用途。图表依赖随监控模板按需引入，已有项目升级时保留原来的宿主和业务代码。

## 创建一个监控页面

在解压后的 `serein/` 目录中执行，目标目录须为空或尚未创建。

```sh
node scripts/serein.mjs create ../Monitor --target react --layout monitoring
node scripts/serein.mjs inspect ../Monitor
node scripts/serein.mjs components "实时监控" --project ../Monitor --json
```

将 `react` 换成 `desktop`、`tauri` 或 `native` 即可选择其他宿主。示例使用离线数据，每 5 秒推进 1 个模拟分钟。接入业务时请替换演示时钟和数据源。

[指标与趋势](../../chart-trends.md)　·　[实时监控](../../chart-monitoring.md)　·　[组件索引](../../browse.md)　·　[使用与升级](../../reuse.md)

## 对照两个示例

在两端的监控页选择 **14:00 到 14:14**，都应显示 15,096 次请求、12,325 次完成、81.6% 完成率和 77 ms 平均耗时。切到「按时间」可看到 14:09 的请求量为零。切换到「部分缺测」再查看趋势，可以区分零值和缺失的采样。
