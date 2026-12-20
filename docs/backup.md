# 恢复 Serein 1.0.0

[项目主页](../README.md)　·　[私有备份附件](https://github.com/Leon0555/Serein/releases/tag/untagged-4c98a4e67786f3ebe433)　·　[固定版本](https://github.com/Leon0555/Serein/tree/v1.0.0)　·　[复用指南](reuse.md)

`main` 保留日常开发的源码和文档。`v1.0.0` 指向首版源码提交 `4fbf9a5`。程序、示例工程和四份阶段快照单独存放在本仓库的 **Releases 草稿** 中。请使用有权访问该草稿的账号。若只克隆仓库，可以从源码构建。若要拿到当时交付的完整程序，请下载附件。

## 按需取用

| 目的 | 下载 | 解压后 |
| --- | --- | --- |
| 使用工作台 | `Serein-Atelier-1.0.0-win-x64.zip` | 打开 `Atelier/Serein Atelier.exe` |
| 在新对话使用 Serein | `Serein-Skill-1.0.0.zip` | 将完整的 `serein` 目录放到 Codex 的 `skills` 下。已有版本先留存。 |
| 试用拾光 | `Shiguang-0.1.0-win-x64.zip` | 在 `Shiguang/release` 下打开拾光，仅处理 5 个内存样本 |
| 复查拾光源码和测试 | `Serein-Project-Files-1.0.0.zip` | 有 `Shiguang` 源码、测试、截图和本地依赖包。根目录还保留交付说明、原始校验表与技能包。 |
| 回看四次交付 | `Serein-Baselines-1.0.0.zip` | 包含 0.1.0、0.5.0、0.9.0、1.0.0 源码与当时的前端构建结果 |

Windows 程序要保留整个目录。单独下载的技能与项目文件中的 `Serein-1.0.0.zip` 内容相同。备份不带用户配置、凭据、全局依赖缓存或已有的开发环境。

## 在空目录恢复全部内容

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
