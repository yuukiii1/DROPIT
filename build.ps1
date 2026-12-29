# Makes dist\DriveShop-<version>.zip: the panel and its installer. Unsigned; install.ps1 turns on CEP debug mode.
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$panel = Join-Path $root "com.driveshop.cep"
if (-not (Test-Path (Join-Path $panel "js\client.json"))) { throw "js\client.json is missing. A release without it cannot open Drive folders." }
if (-not (Get-Content (Join-Path $panel "js\client.json") -Raw | ConvertFrom-Json).api_key) { throw "js\client.json has no api_key. Drive folders would not work." }
node --test (Join-Path $root "test\*.test.js")
if ($LASTEXITCODE -ne 0) { throw "Tests failed. No package made." }
[xml]$manifest = Get-Content (Join-Path $panel "CSXS\manifest.xml")
$version = $manifest.ExtensionManifest.ExtensionBundleVersion
$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "DriveShop-$version.zip"
Compress-Archive -Force -DestinationPath $zip -Path $panel, (Join-Path $root "install.ps1"), (Join-Path $root "README.md")
"Made $zip"
