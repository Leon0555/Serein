# Serein 2.7.0 · 从需求找到可复用的实现

在装有 Serein 的项目里，先描述要完成的事。无需先猜组件名称。新工程指定目标宿主，已有工程传入项目目录，二者选一。

```text
node "<Skill>/scripts/serein.mjs" components "把一批文件拖进来，显示处理进度，失败的可以重试，重开后能查到历史记录" --target desktop --brief
node "<Skill>/scripts/serein.mjs" components "按目录浏览和筛选，预览、批量移动、误删恢复，刷新后保留结果" --target react --brief --json
node "<Skill>/scripts/serein.mjs" components "监控趋势，能暂停恢复，修改刷新间隔和阈值，保存设置" --project "<工程目录>" --brief --json
```

## 先读任务建议，再看接口

复合任务可返回 `plan`。只在 `mode=create` 时参考推荐布局。原生默认布局返回 `null`，创建工程时省略 `--layout`。既有项目沿用原宿主和锁定版本，检查可选依赖。按 `steps` 核对原需求，`support` 说明职责，`status` 只表示相关组件在当前项目中的可用性。配套用例和候选接口见 `guide` 及 `items`。

| 任务 | 复用入口 | 应用承担的部分 |
| --- | --- | --- |
| [文件批处理](../../../skills/serein/references/tasks/files.md) | 文件输入、进度、重试、设置 | 校验来源、保护原件、队列取消、历史保存 |
| [本地资料库](../../../skills/serein/references/tasks/assets.md) | 目录、筛选、抽屉、页内勾选 | 跨页选择、持久副本、还原与冲突处理 |
| [数据监控](../../../skills/serein/references/tasks/monitoring.md) | 指标、趋势、数值输入 | 采样时钟、暂停恢复、阈值判断、写入与重试 |

检索在本地按词组和动作规则匹配，支持直接使用、组合使用、业务实现、平台不支持和待核实五类判断。它可能漏掉同一分句中的限定条件。请保留原始需求，按动作补查，单独验证权限、数据和错误恢复。空结果不代表宿主缺少能力。

## 精确回查和原生图例

用 `id:number` 在原生端找到 `Field::number`，用 `serein_charts::number` 查格式化函数。裸名称 `number` 默认指向数值输入。其他 API 仍按公开名称查询。

原生趋势图按文字实际宽度排列图例。标签和数值成组换行，超长标签可通过悬停查看。建议用四字中文、四位数和明暗两种模式对照窄窗。
