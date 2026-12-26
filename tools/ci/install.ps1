# Use checksummed release archives without changing the machine's installed tools.
[CmdletBinding()]
param([Parameter(Mandatory)][ValidateSet("proof","code")][string]$Job)
$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
$base = Join-Path $env:RUNNER_TEMP "opensha-tools"
New-Item -ItemType Directory -Path $base -Force | Out-Null
if ($Job -eq "proof") {
    $url = "https://github.com/leanprover/lean4/releases/download/v4.19.0/lean-4.19.0-windows.zip"
    $digest = "2c197a74b6d9c4d46363e34e06591165ed848237ba66de849f8b8d5539eb3895"
    $bin = Join-Path $base "lean-4.19.0-windows/bin"
} else {
    $url = "https://github.com/longbridge/nsh/releases/download/v0.9.0/nsh-windows-x86_64.zip"
    $digest = "2fded0e8d9634a81e4d9cabba297a7e1a17786664f318eb19851c873e856a8c4"
    $bin = Join-Path $base "nsh/bin"
}
$archive = Join-Path $base ([IO.Path]::GetFileName($url))
curl.exe --silent --show-error --fail --location --retry 3 --max-time 300 $url -o $archive
if ($LASTEXITCODE -ne 0) { throw "Download failed for $url" }
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $digest) { throw "Digest mismatch for $url" }
tar.exe -xf $archive -C $base
if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $bin)) { throw "Extraction failed for $archive" }
Add-Content -LiteralPath $env:GITHUB_PATH -Encoding utf8 -Value $bin
