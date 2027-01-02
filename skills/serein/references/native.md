# Windows 11 x64 · Rust 原生

原生模板使用 egui 和 eframe。它适合需要 Rust 直接绘制的桌面工具。若要 React 页面配合 Rust 命令，使用 [Tauri](tauri.md)。

## 原生视觉与密度

界面密度沿用 Appearance 的 row、button 与间距，保持同组文字和并排标题的基线。用逻辑单位检查相邻行的起点。树节点随缩进预留至少 24 个逻辑单位宽的展开区，长标签提供键盘焦点提示。路径空间不足时先折叠上级目录，避免挤掉当前名称。

同一设置的互斥值用 `serein_native::ui::segments`，同组等宽等高，宽度按最长标签及图标留白计算。2.5.1 起，有行标题时用 `ui::segment_row(ui, a, "mode", (Icon::Monitor, "明暗模式"), false, &mut mode, &items)`。空间不足时整组移到标题下方，保留稳定键和从左到右的顺序。整行仍放不下时改用选择器。用长标签、方向键和鼠标核对高亮、焦点与点击区域。独立操作按钮与导航标签保持自然宽度。

## 设置与文稿

在已有工程查 `components "设置卡片" --project <路径>` 和 `components "分栏" --project <路径>`。示例可用时，分别将 `assets/library/settings.rs` 和 `assets/library/inspector.rs` 放到未被占用的 `src/bin/`，用 `cargo run --locked --bin settings` 或 `cargo run --locked --bin inspector` 试用。保留现有主程序。

- 保存队列从根模块导入 `serein_native::Autosave`。用宿主的时钟和写入结果驱动，失败保留最新草稿，用户明确重试后再写入。示例只改内存。
- `serein_native::ui::Split::new` 使用持久的列表宽度。编辑使用 `dialog` 和 `EditSession`，按 Esc 先处理日期弹层和输入法，放弃修改后焦点回到原按钮。
- `Field::number` 和 `Field::multiline` 是方法。数字保留字符串草稿，用 `Quantity` 复核后再提交。

## 素材库

`create --target native --layout assets` 生成独立的 egui 应用，示例数据位于 `src/library.json`。页面状态由 `src/assets.rs` 保存。已有工程可用 `components --project <目录>` 确认 `serein_native::ui` 的公开入口和可复制用法。目录、筛选与命令的六个入口从 2.1.0 开始提供。2.2.0 增加页内选择、菜单、批量工具栏、就地改名和短列表排序。2.0.0 的 Selector 仅支持单选。可搜索多选用 `MultiSelector`，时间输入用 `TimeInput`，`CommandMenu` 在宿主注册并通过 `prepare_input` 处理输入法和长按。目录树默认使用 `TreeListVariant::NoGuides`。如需辅助线，从 `serein_native::ui` 引入 `TreeListVariant`，设置 `tree.variant = TreeListVariant::LineGuides`。素材库页面通过 `library.tree.variant` 配置。

## 创建或接入

- **新工程**　在空目录按 [SKILL.md](../SKILL.md) 选择 `--target native`，通过 `--theme` 指定[主题](#主题与窗口布局--263-起)，例如 `--theme jade`。Node.js 仅用于套件脚本。生成后需要 Rust 稳定工具链、Visual Studio C++ 构建工具和 Windows SDK。首次构建可能需要下载 Cargo 依赖。
- **已有 Cargo 工程**　从完整套件的 `assets/native/vendor/` 找到 `serein-native-<版本>`。复制整份源码和 `assets/native/SEREIN-*.md`。在原有 `[dependencies]` 下按实际目录添加 `serein-native = { version = "=<版本>", path = "vendor/serein-native-<版本>" }`。沿用项目自己的锁文件和入口。可单独参考这个库的 `examples/minimal.rs`。
- **已有 Tauri 工程**　即使包含 `src-tauri/Cargo.toml`，仍用原项目的 React 组件与 Tauri 接口。不要把 native 模板覆盖上去。

在生成工程中修改 `project.json` 的窗口名、主题和 `src/` 内的业务代码。模板里的文件名片演示选择文件、中文输入、复制信息和明暗偏好。保留 `Surface::install`、`Surface::sync` 和 `guard_ime`。选择文件取消时保留已有内容。偏好保存在 `%LOCALAPPDATA%\<id>\mode.json`。

## 窗口与应用图标

新工程可在 `create` 时添加 `--icon "./logo.png"`，已有工程用 `brand . --icon "./logo.png" --dry-run` 预览。编译时，`build.rs` 从 `public/app.png` 生成窗口图标和 16、24、32、48、64、128、256 像素的 Windows 图标。MSVC 使用 Windows SDK 的 `rc.exe`，GNU 使用 `windres`。缺少资源编译器时仍会提供窗口图标，并提示 EXE 图标未写入。安装工具后重新运行构建脚本再验收。

2.5.1 及更早的原生工程没有这套入口。只改名、改初始主题可直接使用 `brand`。若还需要图标，先创建同布局的临时新工程，对照合并以下内容。

1. 放置 `public/app.png`，合并 `build.rs` 和 `Cargo.toml` 中的 `[build-dependencies]`。保留项目自己的构建逻辑和依赖版本。
2. 参考 `src/host.rs` 的 `viewport()`，在 `src/main.rs` 的 `NativeOptions` 里用 `host::viewport()` 初始化视口，保留原有尺寸和窗口行为。
3. 检查 Cargo 锁文件变动后重新构建，分别核对标题栏和 EXE。执行 `brand .` 复核配置。`upgrade` 不会自动重写这些文件。

## 需要 Atelier 的设计时

在工作台选择「设计值 JSON」导出。把文件放到应用内，用 `Design::from_json(include_bytes!("../my.tokens.json"))?` 解析，传给 `Surface`。原生组件库自带十种主题，也可以只传 `Preset`。可编辑的主题预设 JSON 要先在 Atelier 导入并重新导出设计值。

## 升级和回退

以下仅适用于由通用 Skill 创建、带 `serein.lock` 的原生工程。手动依赖按项目自己的 Cargo 流程维护。

1. 运行 `node "<tool>" inspect .` 和 `node "<tool>" version --target native`。检查工作树并保留本地修改。
2. 先用 `node "<tool>" upgrade . --dry-run` 检查将切换的库、目录和锁文件。仅在得到版本切换授权后运行 `node "<tool>" upgrade .`。脚本核对已有源码摘要、新版依赖和锁定版本，保留旧库。仅切换兼容的本地源码依赖，业务代码、应用名和外观不变。库的依赖关系变化或手工改过受管文件时，停下核对差异。
3. 需要撤销最近一次升级时，先运行 `node "<tool>" rollback . --dry-run`。确认后执行 `node "<tool>" rollback .`。保留 `.serein/native-rollback.json` 和旧库直到确认无需回退。回退不会还原业务代码和个人设置。
4. 每次切换后执行 `cargo test --locked`、`cargo build --release --locked`，试用实际应用。使用已缓存的依赖可加 `--offline`。交付时随应用保留许可和第三方声明，不携带个人偏好或本地回退记录。

## 可选监控模板

使用 `--layout monitoring` 创建含图表包的工程。组件查询、示例和数据口径见[时间与图表](monitoring.md)。普通项目的依赖保持不变。

## 主题与窗口布局 · 2.6.3 起

经典系列为落日（sunset）、海洋（ocean）、松石（turquoise）、鸢尾（iris）、夜幕（nocturne）和雾影（mist）。深邃系列为宝石（jade）、橙光（vermilion）、紫霭（lavender）和星海（stellar）。切换系列只浏览作品，选择具体主题才会生效。深邃系列始终使用深色侧栏，内容区独立响应明暗模式。雾影在浅色下使用雾灰侧栏，深色下使用哑光炭黑。

普通窗口使用 18px 外圆角，最大化时恢复直角。Native 的圆角随显示比例缩放，独立阴影不接收鼠标输入。Windows 高对比度模式沿用系统外框。

窗口布局、界面主题和明暗模式独立保存。普通设置仅提供布局，侧栏配色随主题变化。预览版旧侧栏按配色映射到新主题，保留布局、明暗和已有自定义色值。海洋和星海使用不同标识。

使用 SidebarStyle::themed(layout, prefs.theme, appearance.dark) 得到样式。每帧先用 surface.sync_with_sidebar 同步一体化标题栏，再用 Workspace::with_sidebar 绘制窗口。窗口外观页调用 layout_options，只持久化 layout。开发者仍可直接构造 SidebarStyle 和使用 sidebar_options。保留系统窗口装饰与缩放能力，Windows 高对比度自动使用原生标题栏。无侧栏应用沿用 surface.sync。
