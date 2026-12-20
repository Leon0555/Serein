# 把模板接到产品

应用入口为 `src/main.tsx`。用 `project.json` 选布局、默认主题、语言和可用功能，业务代码优先替换 `src/workspace.tsx`。没有真实需求时可以移除清单的样式和文案。侧栏导航项目由 `items` 注册，命令面板复用同一组动作。新增业务页时同改 `Page`、导航和内容映射。切页会卸载当前页面，跨页面的草稿存放在上层或业务存储里。

## 外观与窗口

- `project.json.name` 是界面名称。桌面成品还需保持 `package.json.productName` 和 `index.html` 标题一致。`package.json.name` 是应用 ID 的稳定部分，改它会得到新的数据目录。
- 应用默认使用 `public/app.png` 作为窗口和界面的固定图标。换成独立的方形 PNG。原生可执行文件资源另行处理。
- 保留 `SereinProvider` 和两份样式入口。新页面优先使用 `--base`、`--panel`、`--rail-bg`、`--hairline`、`--ink`、`--muted`、`--accent`、`--radius-card` 和 `--radius-control`。外框由宿主维护。设置会写入当前应用的本地存储，改默认值不会覆盖旧用户的选择。
- 用 `useSerein()` 读取 `t(中文, 英文)`、`dark`、`design`、`reduce`、`ms`。以 `ms` 或 `--motion` 控制动效，支持系统减少动态效果。
- 要使用 Atelier 导出的主题，从 `@serein/tokens` 导入 `decodeTheme`，传入 JSON 文本，在 `result.ok` 后把 `result.value` 作为初始设计。单份文件上限 32 KB。动效文件使用 `@serein/motion` 的 `decodeMotion` 和 `motionSettings`。
- 桌面功能通过 `src/platform.tsx` 访问。预加载仅提供有限能力。新增文件操作时，主进程验证窗口、参数及授权的目标。保留渲染器沙箱、上下文隔离和本地内容策略。普通 React 入口为 `src/platform.ts`。

## 选组件

| 从哪里取 | 常用 API |
| --- | --- |
| `@serein/ui` | `Button` 用 `label`、`variant`、`onClick`。输入用 `TextInput`，开关用 `Switch`，受控字段都用 `value`、`onChange(value)`。保持 label 可访问。 |
| `@serein/ui` | `Modal` 用 `title`、`close`、`dirty`、`size`。有未提交输入时让用户决定是否放弃。轻操作用 `notify(内容, 撤销回调)`。错误就近展示。 |
| `@serein/ui` | `DataGrid` 使用稳定的 `id`、`rowKey`、`columns`。列用 `key`、`label`、`width`。普通文本默认 100 行起虚拟化。使用 `render` 的列按常规方式显示。 |
| `@serein/layouts` | `SidebarLayout` 接收导航、品牌和侧栏偏好。列表和详情用 `SplitLayout`，摘要和表格用 `DashboardLayout`，小工具用 `CompactLayout`。 |
| `@serein/motion` | `useMatch`、`useModeChange`、`motion`、`slide`。在现有转场上修改，避免叠加多个入场动画。 |

安装后可在项目内读取 `node_modules/@serein/<包名>/src` 的真实类型与实现。例如 `ui/src/controls.tsx`、`ui/src/grid.tsx`、`layouts/src/panels.tsx`。优先按当前项目锁定版本的签名调用。
