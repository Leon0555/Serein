# Serein 2.0.1　·　日期输入与键盘选择

[下载 Atelier 和通用 Skill](https://github.com/Leon0555/Serein/releases/tag/v2.0.1)　·　[已有项目升级与回退](../../reuse.md#升级回退与交付)　·　[继续使用 Serein Native 2.0.0](https://github.com/Leon0555/Serein/releases/download/v2.0.0/Serein-Native-2.0.0-win-x64.zip)

Atelier 和通用 Skill 中的 Electron、Tauri、Web 模板使用 [Astryx 0.7.36](https://github.com/meta/astryx/blob/v0.7.36/packages/core/CHANGELOG.md)。两个修复都来自 Astryx，Serein 在实际桌面窗口里验证了以下行为。

## 在 Atelier 的组件库里试用

| 位置 | 操作 | 预期结果 |
| --- | --- | --- |
| 筛选记录 | 将开始日期设为 `2028/02/30`，按 Tab | 保留原文并提示日期不存在，暂时隐藏结果 |
| 筛选记录 | 将日期改为 `2028/02/29` | 错误消失，显示闰日及次日的两条记录 |
| 日期时间 | 输入 `2026/04/31` 或 `meeting 3` | 提示检查输入，提醒预览不会套用其他日期 |
| 表单 → 保存位置、选择 → 同步内容 | 聚焦选择框，长按 Enter 或空格 | 列表保持展开，原选择不变。松开后可以正常选择，按 Esc 焦点回到选择框 |

## 已有项目

单独更新 Atelier 或 Skill 不会更改已有项目。使用新版 Skill 在目标项目内执行 `inspect`，确认版本后再执行 `upgrade`，按项目说明安装锁定依赖并构建。需要撤销时可用 `rollback` 恢复上次的框架依赖。业务数据请单独备份。

本地使用 2.0.0 和 2.0.1 的 Skill 压缩包验证了三类项目前端的升级、回退及再次升级，保留业务代码和升级后新增的修改。Rust 原生组件与模板仍为 2.0.0。

## Windows x64 本地验证

Atelier 63 项，浏览器 7 项，设计值 7 项，Skill 16 项，便携包 3 项，共 96 项通过。另在独立项目编译了 12 个 TSX 示例。中文组词使用 Chromium 输入法事件模拟。Tauri 前端在本地构建，MSVC 宿主由 [Windows CI](https://github.com/Leon0555/Serein/actions/workflows/windows.yml) 编译和测试。
