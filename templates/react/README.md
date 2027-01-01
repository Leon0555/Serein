# React 项目

在本目录用 Node 22.12+ 和 pnpm 11.25.0 执行 `pnpm install --frozen-lockfile`，用 `pnpm dev` 启动。修改 `src/workspace.tsx` 接入产品。用 `pnpm build` 生成静态文件，`pnpm exec vite preview --host 127.0.0.1` 本地预览。

`project.json` 控制布局、名称与外观初值。项目包含四个随附的界面包。保留 vendor 目录、依赖清单及 pnpm 两份 YAML。该入口只依赖浏览器。首次修改默认值时使用新的浏览器配置，以免先前保存的个人偏好覆盖它们。请随部署结果提供 `SEREIN-LICENSE.md` 和构建产生的 `THIRD-PARTY.md`。

## 同源部署和清单数据

为同一来源的每个应用设置不同的 `--id`。Web 使用 `package.json` 中的 `name` 区分记录与偏好，改显示名不会移动数据。清单和偏好写入依赖 Web Locks，请使用 HTTPS 或 localhost。多标签页会同步清单和外观。等待写入时可继续编辑，已提交的内容保存后保留后续草稿。确认放弃时取消尚在等锁的提交。清单含空白或重复 ID 时保留原文，先修复数据再试。不要把存储键当成访问权限隔离。

2.6.0 及以前的通用键 `app.items.v1`、`app.preferences.v1` 缺少所属项目。新模板不自动导入或删除。旧项目升级仍保留业务源码，先备份并确认归属，再按需合并 `src/storage.ts`、`src/workspace.tsx`、`src/preferences.tsx` 与 `src/main.tsx` 的更新。迁移时只向空的目标键写入已核实的数据，保留旧值直到确认。

## Serein 框架许可

随附的 Serein 组件与模板采用 Apache 2.0，见项目根目录 SEREIN-LICENSE.md。你可以为独立业务代码选择其他许可。请在再分发时标明对框架文件的修改并保留适用声明。

维护者政策禁止直接或间接使用 Claude Code 读取、使用或处理 Serein 材料及其衍生部分。该政策不增加 Apache 2.0 的许可条件。
