# Use the exact previous public Skill. No checkout of the old branch or release credentials.
param([string]$Archive, [switch]$CheckDesktop)
$ErrorActionPreference = 'Stop'
$root = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')
$area = Join-Path $root ('.cache/previous-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $area -Force | Out-Null
$previous = '2.6.0'
$digest = 'acfa5653f94f9636d3c6c2127cdfb5cdd5f1a9e5c250427d4384d5d8b209da45'
if (!$Archive) {
  $filename = "Serein-Agent-Skill-$previous.zip"
  $Archive = Join-Path $area $filename
  Invoke-WebRequest -Uri "https://github.com/Leon0555/Serein/releases/download/v$previous/$filename" -OutFile $Archive -TimeoutSec 90
}
if ((Get-FileHash -LiteralPath $Archive -Algorithm SHA256).Hash -ne $digest) {
  throw "Unexpected Serein $previous archive. Refusing to run it."
}
[IO.Compression.ZipFile]::ExtractToDirectory((Resolve-Path -LiteralPath $Archive).Path, (Join-Path $area 'skill'))
node (Join-Path $PSScriptRoot 'reuse.mjs') (Join-Path $area 'skill/serein') $previous
if ($LASTEXITCODE) { throw 'Previous-release round trip failed.' }
if ($CheckDesktop) {
  pnpm test:standalone --previous (Join-Path $area 'skill/serein') --online
  if ($LASTEXITCODE) { throw 'Upgraded desktop consumer did not complete the round trip.' }
}
