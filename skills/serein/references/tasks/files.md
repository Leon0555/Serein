# 批量处理 · 从用户选择到可取消队列

新建桌面工程可选 `--target desktop --layout sidebar`。已有工程保持宿主、存储位置和权限。组件只负责交互。先看 [文件输入](../../../../apps/atelier/src/recipes/attachments.tsx)、[进度和重试](../../../../apps/atelier/src/recipes/progress.tsx) 及 [偏好](../../../../templates/assets/settings.tsx)。原生用 [记录页](../../../../templates/assets/records.rs) 和 [反馈](../../../../templates/assets/basics.rs)。

## Electron

使用 `SidebarLayout` 时页面标题由布局渲染，正文从第一个操作区开始。

1. 使用 `FileInput` 的 `mode="dropzone"`、`isMultiple`、`maxFiles` 与大小限制。保留键盘可用的选择按钮。把接收区包在 `<div data-batch>` 中。只需要内容时直接在页面读取 File，不传路径。
2. 如果必须处理磁盘文件，保留模板沙箱和隔离策略。在主窗口创建前，通过 `app.whenReady()` 注册独立的会话预加载脚本，使用 `session.defaultSession.registerPreloadScript({type:'frame', filePath})`。在应用的 `sereinRuntimeFiles` 中明确列出额外预加载文件，打包后复测。下面代码只接收用户在指定区域选择的文件。

```js
// 独立的 CommonJS 预加载脚本
const {contextBridge, ipcRenderer, webUtils} = require('electron')
if (process.isMainFrame && process.argv.includes('--serein-role=main')) {
  const accept = e => {
    if (!e.isTrusted || !e.target.closest?.('[data-batch]')) return
    const files = e.type === 'drop' ? e.dataTransfer.files : e.target.files
    if (!files?.length || files.length > 100) return
    ipcRenderer.send('batch:select', Array.from(files, f => webUtils.getPathForFile(f)))
  }
  for (const type of ['change','drop']) window.addEventListener(type, accept, true)
  contextBridge.exposeInMainWorld('batch', {cancel: () => ipcRenderer.send('batch:cancel')})
}
```

3. 主进程核对发送窗口、主帧和应用入口，拒绝非预期来源、空路径、目录、链接和过量输入。验证通过后分配稳定 ID，只把 ID、显示名和状态回传给窗口。不要对页面开放按任意路径读写或发送通用 IPC 的能力。Tauri 用对应作用域下的 Rust 命令。原生由宿主实现文件选择和拖放。
   下例仅示范主进程消息来源校验。由主进程传入已知主窗口和预期的完整入口 URL。用同一校验保护选择、取消和重试。不要依靠窗口刚创建时的启动参数推断身份。

   ```js
   function fromMain(event, win, expectedURL) {
     if (!win || win.isDestroyed() || event.sender !== win.webContents) return false
     const frame = event.senderFrame
     return !!frame && frame === win.webContents.mainFrame && frame.url === expectedURL
   }
   ```

4. [可运行的顺序队列](queue.mjs) 在主进程使用。注入 `processOne(row, signal)` 完成实际处理。用独占创建保护已有输出，失败或取消仅清理本次新建的临时文件。用 `onClick={() => window.batch.cancel()}` 隔离 React 事件，避免把事件对象当作 IPC 参数。按失败 ID 重新排队，已成功项保持不变。
5. 用 ProgressBar 显示真实完成量。历史记录与偏好由应用持久化，ActivityLog 只展示。核对重名时不覆盖、缺失后可重试、取消后没有半成品、重启后历史和偏好仍在。
