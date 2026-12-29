# Makes dist\DROPIT-macOS-build-kit.zip. A Mac turns it into DROPIT-macOS.pkg (see installer\BUILD-ON-MAC.txt).
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
if (-not (Test-Path (Join-Path $root "com.dropit.cep\js\client.json"))) { throw "js\client.json is missing. A release without it cannot open Drive folders." }
node --test (Join-Path $root "test\*.test.js")
if ($LASTEXITCODE -ne 0) { throw "Tests failed. No kit made." }

$dist = Join-Path $root "dist"
$zip = Join-Path $dist "DROPIT-macOS-build-kit.zip"
$stage = Join-Path $env:TEMP ("dropit-mac-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force $dist, $stage | Out-Null
try {
    Copy-Item -Recurse (Join-Path $root "com.dropit.cep") $stage
    foreach ($name in "manifest.illustrator.xml", "pkg-background.png", "BUILD-ON-MAC.txt") {
        Copy-Item (Join-Path $root "installer\$name") $stage
    }
    # bash needs LF line endings
    $sh = [IO.File]::ReadAllText((Join-Path $root "installer\build-pkg.sh")) -replace "`r`n", "`n"
    [IO.File]::WriteAllText((Join-Path $stage "build-pkg.sh"), $sh, (New-Object Text.UTF8Encoding($false)))
    if (Test-Path $zip) { Remove-Item -Force $zip }
    # Windows' own tar writes forward slashes; other zip tools here write backslashes, which break on macOS
    & "$env:SystemRoot\System32\tar.exe" -a -c -f $zip -C $stage (Get-ChildItem $stage -Name)
    if ($LASTEXITCODE -ne 0) { throw "tar.exe failed with exit code $LASTEXITCODE" }
    "Made $zip"
}
finally { Remove-Item -Recurse -Force $stage }
