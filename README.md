# Serein

**1.0.1　/　Windows 11 x64　/　Electron · React · Astryx**

Serein 是自用桌面界面框架。用 Atelier 调好外观与交互，再用 `$serein` 创建独立应用。新应用拥有自己的名字、图标、依赖和版本，开发与运行都可以脱离 Atelier。

[下载与恢复](docs/backup.md)　·　[开始体验](#在这台电脑上打开)　·　[创建自己的应用](docs/reuse.md)　·　[复用组件](docs/components.md)　·　[本轮验证](docs/preview/1.0.1/README.md)　·　[开发路线图](docs/roadmap.md)

[私人使用与商业开发授权](LICENSE.md)　·　[术语表](GLOSSARY.md)　·　[架构决策](docs/adr/README.md)　·　[Windows 自动检查](https://github.com/Leon0555/Serein/actions/workflows/windows.yml)

![落日主题下的 Serein Atelier 工作台](docs/preview/1.0.0/atelier.png)

## 在这台电脑上打开

从 GitHub 下载时，先看[私有备份与恢复指南](docs/backup.md)。源码与大体积的 Windows 程序分开保存。

本机交付目录为 `release/1.0.1/`。双击 `Atelier/Serein Atelier.exe` 即可打开，复制到别处时保留完整的 Atelier 文件夹。开发构建可通过根目录的 [Atelier.cmd](Atelier.cmd) 打开。默认使用「落日」，明暗跟随系统。窗口默认 18 px 圆角，支持缩放、最大化和还原。品牌标志采用[落霞](docs/brand/README.md)，切换主题时保持不变。

**建议先试「主题编辑」**。选「落日」作为起点，切到浅色，把强调色改为 `#225C82`，再试试右侧的收藏和开关。原稿和草稿会同步响应，方便对比。用撤销和重做找回喜欢的颜色，再保存到「我的预设」。可以只存一份，或同时应用到工作台。

[试用主题文件](docs/preview/0.9.0/theme.json)　·　[试用动效文件](docs/preview/0.9.0/motion.json)

![同一份旅行相册在原稿与蓝色草稿下的表现](docs/preview/0.9.0/theme.png)

| 想体验什么 | 从这里开始 |
| --- | --- |
| 视觉与密度 | **工作台** 切换五套主题、明暗、密度与圆角，保存为预设。右侧可复制或导出 CSS 变量和 JSON。 |
| 编辑与迁移 | **主题编辑** 分别调校浅深色，检查文字对比度。导入或导出 JSON，之前的版本 1 主题文件也能读取。 |
| 常用控件 | **组件库** 试用六种按钮、表单、弹窗与八种页面状态。对照两种外观，调整参数后复制 TSX 示例。 |
| 模拟工具 | **布局示例 → 多栏工作区** 载入线路并启动模拟。模拟保存失败、重试、应用更改后，到操作记录里回看过程。所有线路都只存在于内存中。 |
| 布局与表格 | **布局示例** 选择侧边导航、多栏工作区、对话、仪表盘或极简工具。仪表盘含 1,200 条模拟事件，支持筛选、多选、调整列宽与排序。 |
| 窗口与托盘 | **窗口外观** 打开独立预览，再回到主窗更换主题。**设置** 可切换语言、开启托盘并决定关闭窗口时的行为。 |
| 动效与快捷键 | **动效实验室** 慢放和重播徽标、按钮、开关、导航与页面切换，导出动效 JSON。按 Ctrl+K 搜索命令，Ctrl+B 收起侧栏，Ctrl+, 打开设置。 |

[明暗对照](docs/preview/0.9.0/components.png)　·　[动效实验室](docs/preview/0.9.0/motion.png)　·　[紧凑窗口](docs/preview/0.9.0/compact.png)　·　[操作记录](docs/preview/0.9.0/events.png)　·　[0.9.0 体验](docs/preview/0.9.0/README.md)　·　[原型外框对照](docs/preview/compare.html)

### 关闭后会留下什么

- 默认关闭即退出。开启托盘并选择「收至托盘」后，关闭会释放窗口和网页内容，点击托盘图标重新打开。需要彻底退出时使用托盘菜单。
- 外观、预设、语言、列偏好与窗口位置保存在本机。主题草稿可在同一窗口的页面间保留。关闭窗口或切换原生外框前，请先保存或导出。离开动效实验室前，请先导出要保留的参数。模拟线路和临时留言供当次操作体验，关闭对应页面或窗口后可能清空。
- 本机交付的是 Windows x64 便携目录。macOS 尚未实测。开发仓库不跟踪便携程序和个人配置。

## 分享前先选对文件

- **让朋友体验工作台**　发送 `Serein-Atelier-1.0.1-win-x64-Share.zip`。解压后直接运行，保留整个目录。
- **授权朋友开发自己的产品**　使用[授权说明末尾的记录示例](LICENSE.md)明确使用人和版本，再提供开发套件。获得授权的个人可销售自己的成品，框架及开发工具需另行许可才能转交。

## 在另一个项目里用

将新对话的工作目录设为目标工程。安装过技能后，可以直接说下面这句话。

> 用 $serein 创建「拾光」，一个批量重命名桌面工具。用极简布局、松石主题，保留设置，关闭托盘。可以预览、逐行修改、确认和撤销。只操作内存样本。

![拾光使用松石主题和极简布局](docs/preview/1.0.0/shiguang.png)

「拾光」在没有设计访谈记录的独立会话中创建。模板负责窗口、外观设置和基础布局，重命名规则由示例实现。只有 5 个内存样本，试用时不会改动本地文件。

[从零开始](docs/reuse.md)　·　[只接入 React 组件](skills/serein/references/react.md)　·　[手动升级与回退](skills/serein/references/maintenance.md)

## 在开发环境构建

本机使用 Node.js 24 和 pnpm 11.25.0。首次准备 Electron 运行时需要联网。进入仓库根目录后执行下列命令。

~~~powershell
pnpm install --frozen-lockfile
pnpm build
pnpm start
~~~

修改渲染页面后重新构建。执行 `pnpm test` 检查应用，也可单独执行 `pnpm test:desktop` 或 `pnpm test:browser`。桌面交互测试会短暂打开真实窗口，使用临时配置。Windows 浏览器检查使用本机 Edge。

`pnpm kit` 生成可独立安装的技能与两个模板。`pnpm test:kit` 检查创建、锁定和异常输入。`pnpm portable` 生成 Windows 便携版，已有同版本目录会保留。需要重新构建时先把旧目录另存。运行 `pnpm test:portable` 读取文件属性并实际启动成品。

[Windows CI](.github/workflows/windows.yml) 使用锁文件重建并验证应用、浏览器、独立套件与成品。跨版本检查从 Git 取回固定的 1.0.0 提交。浅克隆若缺该提交，先执行 `git fetch origin tag v1.0.0`。CI 不发布版本。

[产品需求书](docs/product.md)　·　[架构与设计规范](docs/architecture.md)　·　[共享包](packages/)　·　[Atelier 源码](apps/atelier/)　·　[普通 React 示例](tests/browser/)
