# React 项目

在本目录用 Node 22.12+ 和 pnpm 11.25.0 执行 `pnpm install --frozen-lockfile`，用 `pnpm dev` 启动。修改 `src/workspace.tsx` 接入产品。用 `pnpm build` 生成静态文件，`pnpm exec vite preview --host 127.0.0.1` 本地预览。

`project.json` 控制布局、名称与外观初值。项目包含四个随附的界面包。保留 vendor 目录、依赖清单及 pnpm 两份 YAML。该入口只依赖浏览器。首次修改默认值时使用新的浏览器配置，以免先前保存的个人偏好覆盖它们。请随部署结果提供 `SEREIN-LICENSE.md` 和构建产生的 `THIRD-PARTY.md`。

## Serein 框架许可

随附的 Serein 组件与模板采用 Apache 2.0，见项目根目录 SEREIN-LICENSE.md。你可以为独立业务代码选择其他许可。请在再分发时标明对框架文件的修改并保留适用声明。

维护者政策禁止直接或间接使用 Claude Code 读取、使用或处理 Serein 材料及其衍生部分。该政策不增加 Apache 2.0 的许可条件。
