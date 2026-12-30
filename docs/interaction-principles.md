# Serein 组件设计与交互准则

**Beautiful by default. 生来精致。**　**Looks good. Feels right. 悦目，亦顺手。**

在 Serein 里，同一个动作无论从列表、菜单还是键盘发起，用户都应当知道它会影响谁、是否成功，以及出错后怎样继续。换主题、换窗口宽度、换渲染器，用户学会的操作仍然有效。

这份文档记录长期设计方向。下文的 2.2.0 场景是规划建议，已交付能力以[组件手册](components.md)和[原生库](../native/serein-native/README.md)为准。

**AI 可用性**　每项新能力同时考虑开发与操作。让获准的智能体按任务检索适配当前工程的组件，并通过成品的正常界面识别目标、执行允许的操作、核对结果。AI 应用组件独立提供，普通应用无需接入模型。详见[逐版规划与验证方法](roadmap-next.md)。

## 八个参考来源，各自留下什么

| 来源与借鉴点 | 转成 Serein 的能力 | 在完整页面中怎么判断 |
| --- | --- | --- |
| [Meta Astryx](https://github.com/meta/astryx/tree/main/packages/core/src) · 成熟控件与主题 | React 优先组合公开 API，由 Serein 统一外观、状态、术语和示例。先检查已有封装，再决定是否新增组件。 | 把主题从落日换到海洋，再切深色。菜单、图标、浮层和选中态同步更新，无默认主题残色。 |
| [Microsoft Fluent 2](https://fluent2.microsoft.design/components/web/react/core/toolbar/usage) · 桌面工具栏 | 预留单行操作区。选择后原位显示数量与批量操作，空间不足时先收起低频命令。 | 900px 窗口从未选变为多选，列表首行不跳动。主要操作可见，更多菜单可用键盘打开。 |
| [Apple HIG 关于菜单](https://developer.apple.com/design/human-interface-guidelines/context-menus)与[拖放](https://developer.apple.com/design/human-interface-guidelines/drag-and-drop) · 发现与控制 | 上下文菜单只展示相关操作。常用命令有可见入口，拖动有点击或键盘替代，快捷键遵循目标平台习惯。 | 不用右键也能改名，不拖动也能调整顺序。文字编辑区仍可使用系统复制和粘贴。 |
| [Adobe Spectrum](https://react-spectrum.adobe.com/ActionBar) 与 [React Aria](https://react-aria.adobe.com/selection) · 集合选择 | 区分焦点、选中集合、范围选择起点与执行目标。按稳定 ID 识别条目，按当前显示顺序计算范围。显式区分文件式选择与表格勾选。 | 同名条目不会串选。换页或筛选后，界面显示的数量和实际操作对象一致。 |
| [Radix UI](https://www.radix-ui.com/primitives/docs/components/popover) · 浮层与焦点 | 统一窗口边缘避让、关闭顺序和焦点归还。Esc 优先交给正在输入的控件或最上层浮层。 | 打开弹窗内的菜单，第一次 Esc 只收起菜单。触发项已删除时，焦点回到相邻项或列表。 |
| [shadcn/ui](https://ui.shadcn.com/docs/registry/registry-item-json) · 组件交付 | 将用途、别名、依赖、宿主、版本、可运行示例和限制写进同一份索引。单个组件与完整示例分开判断。 | 新项目能查到示例，旧项目能知道哪些部分可用。查询不会擅自升级工程。 |
| [egui 及其生态](https://docs.rs/egui/latest/egui/struct.DragAndDrop.html) · 原生交互 | 使用稳定控件 ID 保存跨帧状态，复用原生输入、焦点与拖放机制。控件报告操作意图，宿主决定数据写入和恢复。API 以[工程锁定版本](../native/serein-native/Cargo.toml)为准。 | 重绘不会重复提交，中文确认候选词不会触发保存，放弃拖动不会改变顺序。 |
| [GPUI](https://gpui.rs/) 与 [GPUI Kit](https://github.com/longbridge/gpui-kit/blob/main/website/component/dock.md) · 统一命令与工作区 | 同一动作复用 ID、可用条件、目标与执行逻辑。未来工作区沿用稳定面板标识，分别管理布局和内容。 | 同一选择下，按钮、菜单、快捷键和命令面板命中相同目标，给出一致结果。停靠面板留待独立规划。 |

## 让新组件看起来、用起来都像 Serein

- **外观从设计值继承。** 使用[主题与尺寸](../packages/tokens/src/design.ts)和[跨端设计值](design.md)。默认落日、标准密度、卡片 14px、控件 10px。它们是可调整的默认值。品牌标识独立于主题。图标、字体、间距、边框和阴影沿用所在页面的层级。
- **状态各有用途。** 悬停表示可以操作，选中表示操作对象，焦点表示键盘位置。鼠标选中已有明确反馈时，避免叠加装饰性描边。键盘焦点必须可见，错误和危险操作有文字提示。
- **动效解释变化。** 遵循灵动、轻盈、关闭及系统减少动效偏好。状态更新不能等待动画结束。短反馈不推动正文，持续错误留在有关字段或对象旁。
- **两端共享行为。** React 与 Rust 共用同一组输入、预期结果和边界案例，分别用 Astryx 与 egui 实现。平台差异写入示例和索引，不为追求外形一致而损失键盘、输入法或无障碍能力。
- **交付给下一个项目。** 先在真实页面验证，再抽出可复用接口。新能力随附示例、索引和适用范围。只借鉴交互原则不会自动引入参考项目的依赖、图标或品牌资源。

## 用素材库检验这些原则 · 2.2.0 建议

1. **选择与操作。** 在[素材库](browse.md)中单击第一项，Shift 选至第三项，Ctrl 取消第二项。工具栏显示已选两项。右击其中一项保留这组选择，右击组外条目改为单选。切目录、翻页或筛选后清空页内选择。已有表格默认勾选方式保持兼容。
2. **编辑与恢复。** 单选后按 F2 改名。中文选词后仍在编辑，重名或模拟失败时保留输入。多选时禁用单项改名。批量移出后可整组撤销，示例只操作内存数据。排序单独在手动顺序的短列表验证，不与分页或筛选叠加。
3. **跨项目复用。** 用同一组案例核对 Atelier 与 Serein Native，再检查 Electron、Tauri、Web 和原生模板中的接入。索引同步覆盖新增交互及常用旧组件，明确哪些宿主还未实现。

后续评审一项新能力时，先说清用户要完成的动作、可复用的现有实现、需要 Serein 统一的行为，以及能证明它有效的实际场景。未解决具体问题的参考项继续留作储备。
