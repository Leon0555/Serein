# Serein 1.0.1 私有备份与恢复

[首页](../README.md)　·　[私有 Releases](https://github.com/Leon0555/Serein/releases)　·　[固定源码](https://github.com/Leon0555/Serein/tree/v1.0.1)　·　[私人授权](../LICENSE.md)　·　[上一版](#恢复-serein-100)

仓库和 Release 草稿保持私有。登录有草稿权限的账号，选择 **Serein 1.0.1**。下载某一份即可，不需要先恢复 1.0.0。草稿的临时网址不适合作为朋友的下载地址。

| 需要什么 | 附件 | 怎么用 |
| --- | --- | --- |
| 自用或给指定朋友体验 | `Serein-Atelier-1.0.1-win-x64-Share.zip` | 解压后打开 `Atelier/Serein Atelier.exe`。保留整个目录和许可文件。 |
| 为其他应用开发界面 | `Serein-Skill-1.0.1.zip` | 先保存旧版，再将完整的 `serein/` 放进 Codex 的 `skills/`。详见[复用指南](reuse.md)。 |
| 复查第二个项目 | `Shiguang-0.1.1-Project.zip` | 私有示例，含源码、依赖归档、验证记录和 Windows 便携目录。打开 `Shiguang/README.md`。 |
| 核对下载 | `SHA256SUMS.txt` | 将目标文件的 SHA-256 与同名条目比较。 |

技能和示例工程含有开发材料。需要商业开发时，按[授权说明](../LICENSE.md)单独确认使用人和版本。仅供体验时只发第一份。工作台的本机偏好、登录凭据和开发缓存未纳入备份。

### 从命令行取回

以下命令下载三份压缩包与校验表到新目录。只取工作台时，在下载命令后加 `--pattern '*-Share.zip' --pattern SHA256SUMS.txt`。

~~~powershell
gh release download v1.0.1 --repo Leon0555/Serein --dir .cache/backup-v1.0.1
Get-FileHash -Algorithm SHA256 -Path .cache/backup-v1.0.1/*.zip
Get-Content -LiteralPath .cache/backup-v1.0.1/SHA256SUMS.txt
~~~

源码用 Git 取回，便携程序不写入 Git 历史。开发环境和检查步骤见[本地构建](../README.md#在开发环境构建)。1.0.0 的附件和早期阶段快照保留在原草稿中。

---

## 恢复 Serein 1.0.0

[项目主页](../README.md)　·　[私有备份附件](https://github.com/Leon0555/Serein/releases/tag/untagged-4c98a4e67786f3ebe433)　·　[固定版本](https://github.com/Leon0555/Serein/tree/v1.0.0)　·　[复用指南](reuse.md)

`main` 保留日常开发的源码和文档。`v1.0.0` 指向首版源码提交 `4fbf9a5`。程序、示例工程和四份阶段快照单独存放在本仓库的 **Releases 草稿** 中。请使用有权访问该草稿的账号。若只克隆仓库，可以从源码构建。若要拿到当时交付的完整程序，请下载附件。

### 按需取用

| 目的 | 下载 | 解压后 |
| --- | --- | --- |
| 使用工作台 | `Serein-Atelier-1.0.0-win-x64.zip` | 打开 `Atelier/Serein Atelier.exe` |
| 在新对话使用 Serein | `Serein-Skill-1.0.0.zip` | 将完整的 `serein` 目录放到 Codex 的 `skills` 下。已有版本先留存。 |
| 试用拾光 | `Shiguang-0.1.0-win-x64.zip` | 在 `Shiguang/release` 下打开拾光，仅处理 5 个内存样本 |
| 复查拾光源码和测试 | `Serein-Project-Files-1.0.0.zip` | 有 `Shiguang` 源码、测试、截图和本地依赖包。根目录还保留交付说明、原始校验表与技能包。 |
| 回看四次交付 | `Serein-Baselines-1.0.0.zip` | 包含 0.1.0、0.5.0、0.9.0、1.0.0 源码与当时的前端构建结果 |

Windows 程序要保留整个目录。单独下载的技能与项目文件中的 `Serein-1.0.0.zip` 内容相同。备份不带用户配置、凭据、全局依赖缓存或已有的开发环境。

### 在空目录恢复全部内容

用已登录的 GitHub CLI 获取仓库和草稿附件。以下命令在 PowerShell 中执行，遇到错误请先停下。全部附件共约 408 MB。只需要一个程序时可直接从上表选择。

~~~powershell
gh repo clone Leon0555/Serein Serein
if ($LASTEXITCODE) { throw '克隆失败，请检查目标目录与账号' }
Set-Location -LiteralPath Serein
gh release download v1.0.0 --repo Leon0555/Serein --dir .cache/backup-v1.0.0
~~~

在同一个 PowerShell 窗口校验附件。若出错，请重新下载异常文件，校验通过后再解压。

~~~powershell
$ErrorActionPreference = 'Stop'
$packages = Join-Path (Get-Location).Path '.cache/backup-v1.0.0'
$table = Join-Path $packages 'SHA256SUMS.txt'
if ((Get-FileHash -LiteralPath $table).Hash -ne '12ad8c494937a4b75ff04498b0b79b4c340059e227f15d6c2325cd911a8c3d69') {
    throw '校验表不属于本次备份'
}
foreach ($line in Get-Content -LiteralPath $table -Encoding UTF8) {
    $sha, $name = $line -split '  ', 2
    if ((Get-FileHash -LiteralPath (Join-Path $packages $name)).Hash -ne $sha) {
        throw "文件校验失败 $name"
    }
}
Write-Output '5 个压缩包已核对'
~~~

将程序与示例合并到同一目录，历史快照放在 `.cache/baselines`。此步骤只用于新克隆的工作区。

~~~powershell
$dest = Join-Path (Get-Location).Path 'release/1.0.0'
if ((Test-Path -LiteralPath $dest) -or (Test-Path -LiteralPath '.cache/baselines')) {
    throw '已有本机版本，请改用新克隆的目录'
}
Add-Type -AssemblyName System.IO.Compression.FileSystem
foreach ($name in @('Serein-Atelier-1.0.0-win-x64.zip', 'Shiguang-0.1.0-win-x64.zip', 'Serein-Project-Files-1.0.0.zip')) {
    [IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $packages $name), $dest)
}
[IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $packages 'Serein-Baselines-1.0.0.zip'), (Join-Path (Get-Location).Path '.cache'))
Write-Output '可打开 release/1.0.0/README.md'
~~~

附件校验表用于检查 5 个压缩包。恢复后的 `release/1.0.0/SHA256SUMS.txt` 用于核对 233 个原交付文件。若需要从头编译，参考[开发环境构建](../README.md#在开发环境构建)和[本次验收范围](preview/1.0.0/README.md)。

首版以 Windows x64 为准，便携版未签名。修改、删除或发布草稿前，请确认这些内部附件的用途与分发授权。
