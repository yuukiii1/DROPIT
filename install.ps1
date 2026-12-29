# Installs the DROP!T panel for the current Windows user. No administrator rights needed.
$ErrorActionPreference = "Stop"
$source = Join-Path $PSScriptRoot "com.dropit.cep"
$dest = Join-Path $env:APPDATA "Adobe\CEP\extensions\com.dropit.cep"

# The panel is not signed, so CEP needs debug mode.
foreach ($ver in 11..13) {
    $key = "HKCU:\Software\Adobe\CSXS.$ver"
    if (!(Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
    Set-ItemProperty -Path $key -Name PlayerDebugMode -Value "1" -Type String
}

New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
$oldName = Join-Path (Split-Path $dest) "com.driveshop.cep" # the panel before its rename
if (Test-Path $oldName) { Remove-Item -Recurse -Force $oldName }
Copy-Item -Recurse $source $dest
Write-Host "Installed to $dest"
if (!(Test-Path (Join-Path $dest "js\client.json"))) {
    Write-Warning "js\client.json is missing. Drive folders will not work. See README.md."
}
Write-Host "Restart Photoshop, then open Window > Extensions (legacy) > DROP!T."
