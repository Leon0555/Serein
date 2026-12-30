# Serein 2.5.0 · 通用桌面组件补全

这次更新为 React 和 Rust 原生项目提供一套可复用的「记录检查」工作区。Serein Native 在 Windows 上使用 wgpu 的 DirectX 12 后端，解决部分环境中启动后窗口空白的问题。

Atelier 打开「布局示例 → 记录检查」。Serein Native 在侧栏选择「记录检查」或按 Ctrl + 0。

## 试用一条记录

1. 展开另一条文稿的摘要，当前选中项不变。拖动分隔条，或聚焦后用方向键调宽。双击还原。收起再展开，保留手动宽度。
2. 编辑「湖畔手册」备注。切到附件，再看「展览海报」。回到手册的详情，草稿仍在。保存后再次编辑，取消应保留刚保存的内容。
3. 移除当前项，检查相邻项。撤销后原记录和顺序恢复。移除全部后也能逐条撤销。
4. 切到操作日志，向上滚动，等待两次追加。暂停时可复制一行或整个快照。切到另一条记录再回来，检查暂停位置。点击「回到最新」重新跟随。
5. 在 Atelier 中编辑备注，经侧栏切到工作台再返回。原来的记录和草稿会随窗口保留，关闭窗口后清空。

## 在另一个项目复用

在通用 Skill 目录执行 `node scripts/serein.mjs components "记录检查，分栏与操作日志" --project "<工程目录>" --brief`。独立查组件可搜「轻量日志」或「分栏」。

- React 使用 [review.tsx](../../../apps/atelier/src/recipes/review.tsx)。在 SereinProvider 下渲染默认导出，加载 layouts 样式。SplitLayout 的 resizable 默认关闭，preferred 和 onResize 由宿主管理宽度。在页面切换时需要保留状态，可在窗口层调用 useReview，把返回值传给 ReviewPanel 的 model。ActivityLog 按数据源设置 key，并为每个来源保留独立的 reading 对象。传入有序、不可变、ID 稳定的记录。隐藏页签传 visible={false}。
- Rust 使用 [review.rs](../../../templates/assets/review.rs)。放到 src/bin 后执行 `cargo run --locked --bin review`。每条记录独立持有 ActivityLog，调用 push 追加、show 显示。列表宽度由宿主持有。
- 示例用本地计时器模拟追加，最多保留最近 200 条，暂停时额外保留一份有界快照。记录和草稿只在窗口会话中保存。连接真实数据时替换模拟事件，存储策略、日志脱敏和权限由应用决定。
