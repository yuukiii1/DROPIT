# Makes dist\DROPIT-Setup.exe: one file that installs or removes the panel. Not code-signed.
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot
$panel = Join-Path $root "com.dropit.cep"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw ".NET Framework C# compiler not found at $csc" }
if (-not (Test-Path (Join-Path $panel "js\client.json"))) { throw "js\client.json is missing. A release without it cannot open Drive folders." }
if (-not (Get-Content (Join-Path $panel "js\client.json") -Raw | ConvertFrom-Json).api_key) { throw "js\client.json has no api_key. Drive folders would not work." }
node --test (Join-Path $root "test\*.test.js")
if ($LASTEXITCODE -ne 0) { throw "Tests failed. No installer made." }

$dist = Join-Path $root "dist"
New-Item -ItemType Directory -Force $dist | Out-Null
$zip = Join-Path $dist "payload.zip"
$exe = Join-Path $dist "DROPIT-Setup.exe"
if (Test-Path $zip) { Remove-Item -Force $zip }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($panel, $zip)

& $csc /nologo /target:winexe /optimize+ "/win32manifest:$root\installer\app.manifest" "/win32icon:$root\installer\app.ico" "/out:$exe" "/resource:$zip,payload.zip" "/resource:$root\installer\manifest.illustrator.xml,illustrator.xml" /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll "$root\installer\Installer.cs"
if ($LASTEXITCODE -ne 0) { throw "csc.exe failed with exit code $LASTEXITCODE" }
Remove-Item -Force $zip
"Made $exe"
