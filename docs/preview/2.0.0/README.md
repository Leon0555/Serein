# Serein 2.0.0　·　从设计工作台到 Rust 窗口

[下载三个独立包](https://github.com/Leon0555/Serein/releases/tag/v2.0.0)　·　[六个原生页面](../../../native/gallery/README.md)　·　[接入已有项目](../../../native/serein-native/README.md)

## 让同一份设计在两个窗口里生效

在 Atelier 调整「海洋」的圆角与间距，导出「设计值 JSON」。在 Serein Native 按 `Ctrl + 6`，再按 `Ctrl + O`，就能看到这份设计在 Rust 控件上的效果。也可以直接选用 `Native/Examples/Ocean.tokens.json`。

![海洋主题、舒适密度、22 px 卡片圆角、12 px 控件圆角与深色预览](design.png)

文件改变后，按 `Ctrl + R` 重新载入。读取失败时保留最后一次有效的预览。切换预览的明暗模式不会修改工作台预设或主窗口外观。

## 在独立应用中复用

**文件名片** 由通用 Skill 的 `native` 模板生成。在 `Native/Examples/Lumen.exe` 里选一个文件，编辑显示名称，再次选择文件时按 Esc 取消，名称和原文件仍会保留。完整路径默认不参与复制。

![文件名片在深色模式下显示中文名称，用户可以选择是否附上路径](lumen.png)

**计数器** 演示普通 Cargo 工程直接引用原生组件。打开 `Native/Examples/Counter.exe`，点击「加一」观察数字变化。[最小窗口源码](../../../native/serein-native/examples/minimal.rs)只需一个本地 Serein 依赖。

## 验收范围

| 环境 | 核对内容 |
| --- | --- |
| Windows 11 x64 | 外观和偏好、表单与输入、记录筛选和批量操作、设计导入、两个独立示例 |
| Windows CI | 工作台构建、设计值导出、组件测试、独立工程编译、四种生成目标与版本切换 |
| 版本维护 | 兼容的原生库可升级和回退。依赖关系变化或受管源码被修改时暂停切换。已有 React 工程沿用原宿主 |

图片取自 2.0.0 开发验收期间的原生窗口，使用示例数据。macOS 和 Linux 未纳入本次桌面验收。
