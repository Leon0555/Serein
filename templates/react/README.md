# React 项目

在本目录用 Node 22.12+ 和 pnpm 11.25.0 执行 `pnpm install --frozen-lockfile`，用 `pnpm dev` 启动。修改 `src/workspace.tsx` 接入产品。用 `pnpm build` 生成静态文件，`pnpm exec vite preview --host 127.0.0.1` 本地预览。

`project.json` 控制布局、名称与外观初值。项目包含四个随附的界面包。保留 vendor 目录、依赖清单及 pnpm 两份 YAML。该入口只依赖浏览器。首次修改默认值时使用新的浏览器配置，以免先前保存的个人偏好覆盖它们。私人开发授权见 `SEREIN-LICENSE.md`。部署前核对项目内的图标、声明、许可与内容策略。
