# GitHub Issues

Serein 的需求、任务和缺陷统一使用 Leon0555/Serein 的 GitHub Issues。通过 gh CLI 操作。

- 写入前使用 `gh repo view --json nameWithOwner,visibility` 确认目标为公开仓库 `Leon0555/Serein`。提交内容须适合公开，先移除凭据、个人信息及本机路径。写入命令明确指定 --repo Leon0555/Serein。目标不符时停止写入。
- 按授权发布任务时用 gh issue create。用 gh issue view 查看正文、状态、标签和评论，用 gh issue list 查询列表。用 gh issue edit 管理标签，含义见 [triage-labels.md](triage-labels.md)。
- 用 GitHub 子议题拆分工作，用原生依赖记录阻塞关系。不可用时在父任务中列清单，在子任务正文写 Part of #编号，阻塞项写 Blocked by: #编号。
- 用 gh issue comment 记录处理结果和关闭原因，随后用 gh issue close 关闭任务。
- PR 和 Issue 共享编号。遇到不明确的编号先核对类型，外部 PR 默认不进入需求队列。

**PRs as a request surface: no.**
