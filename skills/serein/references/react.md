# 仅在已有 React 工程使用组件

接入时请保留适用的 Serein 许可及第三方声明。下文的 `<tool>` 是本技能目录中 `scripts/serein.mjs` 的绝对路径。

先确认该项目的 React、TypeScript、打包器、包管理器、样式隔离和已有主题。随附组件使用 TypeScript 源码和自动 JSX 转换。已验证组合为 React 19.3.1、Vite 7.3.8、pnpm 11.25.0。

1. 在目标项目以外的空目录生成参考工程。`node "<tool>" create "<临时目录>" --target react --id ui-probe`。它包含四个带版本号的本地归档、锁文件和入口。只需查看生成结果，不要将整个参考项目拷进已有应用。
2. 把需要的归档复制到目标项目 `vendor/`。复制前比较同名文件。UI 需要 tokens、motion、ui 三包。使用布局时再加 layouts。将参考项目 `package.json` 中对应的 `file:` 依赖项、`pnpm-workspace.yaml` 的同名 `overrides` 项合并进项目当前约定。路径以实际安装根为准。保留已有脚本、构建策略和业务依赖。不要在未确认的情况下替换已有 React 主版本或包管理器。
3. 在现有入口导入 `@serein/ui/styles.css`，需要布局时再导入 `@serein/layouts/styles.css`。UI 样式包含 Astryx 重置，先检查原有页面。每个文档只挂一个 `SereinProvider`。局部对照可用 `DesignPreview`。检查 JSX 自动转换、React 去重和 CSS 入口。
4. 用项目自己的依赖安装、类型检查和构建方式更新锁文件。试用真实输入、弹窗和主题切换，检查未引入 Electron 或桌面专用代码。手动接入的项目不直接执行模板升级脚本。

```tsx
import { useState } from 'react'
import { SereinProvider, Button, TextInput } from '@serein/ui'
import '@serein/ui/styles.css'

export function Filter() {
  const [text, edit] = useState('')
  return <SereinProvider>
    <TextInput label="关键词" value={text} onChange={edit} />
    <Button label="清除" isDisabled={!text} onClick={() => edit('')} />
  </SereinProvider>
}
```

若已有根提供器，只嵌入里面的控件。原生 Vite 可能提示忽略依赖的 `use client` 指令，或某个产物超过 500 kB。对照参考工程的 `vite.config.mjs`，按现有项目的打包方式处理和检查实际加载体积。不要全局屏蔽警告。

## 可选监控模板

使用 `--layout monitoring` 创建含图表包的工程。组件查询、示例和数据口径见[时间与图表](monitoring.md)。普通项目的依赖保持不变。
