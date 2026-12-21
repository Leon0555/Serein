# 用 Serein 开始下一个项目

[回到 Atelier](../README.md)　·　[组件用法](components.md)　·　[1.0.1 验证](preview/1.0.1/README.md)　·　[私人授权](../LICENSE.md)

## 选一个入口

| 我想做的事 | 最少需要什么 |
| --- | --- |
| 看控件、调整外观、比较两种方案 | 打开 Serein Atelier。可以导出设计参数、复制代码。 |
| 在 Codex 新建桌面项目 | 本机安装的 `$serein`、Node.js 和 pnpm。工作目录选新产品目录。 |
| 在现有 React 页面使用控件 | 参考[三个包的接入示例](../skills/serein/references/react.md)。保留原路由、脚本和依赖，按需添加布局。 |
| 把成品带到另一台 Windows 电脑 | 复制完整程序目录，保留运行时和第三方声明。无需携带技能、私库凭据和开发环境。 |

### 最快的用法

打开目标工程的新对话，给出名称、用户要完成的动作和关键限制。界面细节可以留给框架。下面是一句可直接使用的请求。

> 用 $serein 做一个「阅读记录」桌面应用。用海洋主题、侧栏布局。能录入书名、按阅读状态筛选，重启后保留记录。先做本地版，保留设置，关闭托盘。

模板提供窗口、主题、布局、偏好和清单示例。后续由开发者或 Codex 写入这个应用的业务逻辑。Atelier 不需要一起运行。

## 安装或迁移技能

首次设置时，从[私有备份](backup.md)下载 `Serein-Skill-1.0.1.zip`，或从原开发机复制 `release/1.0.1/Serein-Skill-1.0.1.zip`。在目标机将包解压到 Codex 的 `skills` 目录，得到 `serein/SKILL.md`、`agents`、`assets`、`references` 和 `scripts`。若目录已有版本，先留存旧版并检查本地改动。只复制源码树内的 `skills/serein` 会缺少随包构建的模板和组件。

在 PowerShell 中，下面两行可确认默认目录里的版本。使用自定义 Codex 目录时，换成实际安装位置。

~~~powershell
$tool = Join-Path $HOME '.codex/skills/serein/scripts/serein.mjs'
node "$tool" version
~~~

新开对话可通过 `$serein` 调用。选择应用标识时使用稳定的小写英文名，后续展示名称可以变更。桌面模板按标识分隔偏好和单实例。两个独立产品应使用不同标识。

## 手动创建桌面项目

已验证 Node.js 24、pnpm 11.25.0。首次构建通常需要联网下载公共依赖与 Electron 运行时。从个人开发目录运行，避开其他应用的工作区。指定不存在或空的目标目录。

~~~powershell
node "$tool" create "./Reading" --name "阅读记录" --id reading-list --theme ocean --layout sidebar
Set-Location -LiteralPath "./Reading"
pnpm install --frozen-lockfile
pnpm build
pnpm start
~~~

| 位置 | 何时修改 |
| --- | --- |
| `project.json` | 改默认主题、语言、布局和功能开关。已保存的用户偏好仍然优先。 |
| `src/workspace.tsx` | 将清单示例换成产品自己的页面、操作和数据。 |
| `public/app.png` | 替换窗口与应用图标。创建时也可以通过 `--icon` 指定方形 PNG。 |
| `vendor/`、`package.json`、两个 pnpm YAML 文件 | 一起保留。锁定的本地归档使使用者能脱离框架仓库安装。 |

用 `--target react` 生成普通网页项目，构建后使用 `pnpm dev`。主题、布局、托盘等选择详见[模板选项](../skills/serein/SKILL.md)与[布局接口](../skills/serein/references/ui.md)。

## 升级、回退与交付

安装新技能不会改变已有项目。进入由模板生成的项目，先运行 `node "$tool" inspect .`，核对框架版本和工作区修改，再决定是否更新。保留源代码快照。下列命令只用于主动升级。

~~~powershell
node "$tool" upgrade .
pnpm install --frozen-lockfile
pnpm build
~~~

重新打开应用，检查数据、偏好与关键操作。需要回到上次切换前的依赖时执行 `node "$tool" rollback .`，再执行上面的安装和构建两行。保留 `.serein/` 中的还原点和旧归档。1.0.0 的原版构建脚本随升级更新，定制文件保留并提示手动合并。回退不撤销业务代码，也不能恢复业务数据。定制的工作区配置、本地路径依赖和手动接入的页面请按[维护指南](../skills/serein/references/maintenance.md)单独处理。

Windows x64 桌面工程用 `pnpm portable` 生成 `release/` 下的版本目录。同名输出不会被覆盖。整个目录需一起携带。1.0.1 桌面模板把 `public/app.png` 写入 exe。产品名、应用版本和说明分别取自 `productName`、`version` 和 `description`，程序未签名。通用模板默认使用 Windows 用户目录保存偏好。「拾光」为了随身携带，单独改用程序旁边的 `profile/`，请放在可写目录。自己用过的配置、测试数据与浏览缓存不随软件分发。

## 维护框架

在 Serein 仓库中运行 `pnpm kit`，从 `.cache/serein-kit.json` 的 `folder` 取得可独立安装的目录。更新共享包后，核对版本及内容，再用 `pnpm kit --refresh-locks` 重新锁定模板依赖。日常构建用原锁文件。校验运行 `pnpm test:kit`。独立交付前再检查现有产品约定、第三方声明、素材、代码和分发授权。
