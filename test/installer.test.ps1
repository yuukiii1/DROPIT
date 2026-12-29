# Checks dist\DROPIT-Setup.exe in a temporary folder. Run with powershell.exe after build.ps1. Installs nothing for real.
param([string]$Shot)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
$asm = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes("$root\dist\DROPIT-Setup.exe"))
$form = $asm.GetType("DropItInstaller.InstallerForm")
function Invoke-Step($name, [object[]]$params) { $form.GetMethod($name, [Reflection.BindingFlags]"NonPublic,Static").Invoke($null, $params) | Out-Null }
function Assert($ok, $what) { if (-not $ok) { throw "FAILED: $what" } }

[string]$ext = Join-Path $env:TEMP ("dropit-test-" + [guid]::NewGuid().ToString("N"))
try {
    New-Item -ItemType Directory -Force "$ext\com.driveshop.cep", "$ext\other.panel" | Out-Null
    [IO.Stream]$payload = $asm.GetManifestResourceStream("payload.zip")
    [IO.Stream]$ai = $asm.GetManifestResourceStream("illustrator.xml")
    function Install-For($ps, $illustrator) { Invoke-Step "Install" ([object[]]($ext.PSObject.BaseObject, $payload.PSObject.BaseObject, $ai.PSObject.BaseObject, $ps, $illustrator)); $ai.Position = 0 }
    Install-For $false $true
    Assert ((Test-Path "$ext\com.dropit.ai\index.html") -and -not (Test-Path "$ext\com.dropit.cep") -and (Test-Path "$ext\com.driveshop.cep")) "Illustrator only leaves Photoshop alone"
    Install-For $true $true
    Assert ((Get-FileHash "$ext\com.dropit.ai\CSXS\manifest.xml").Hash -eq (Get-FileHash "$root\installer\manifest.illustrator.xml").Hash) "Illustrator manifest"
    $src = "$root\com.dropit.cep"
    $want = Get-ChildItem $src -Recurse -File
    foreach ($f in $want) {
        $got = Join-Path "$ext\com.dropit.cep" $f.FullName.Substring($src.Length + 1)
        Assert ((Test-Path $got) -and (Get-FileHash $got).Hash -eq (Get-FileHash $f.FullName).Hash) "installed copy of $($f.Name)"
    }
    Assert (-not (Test-Path "$ext\com.driveshop.cep")) "old panel removed"
    Assert (-not (Test-Path "$ext\*.new")) "no stage folder left"
    Invoke-Step "Uninstall" ([object[]]($ext.PSObject.BaseObject, $false, $true))
    Assert ((Test-Path "$ext\com.dropit.cep") -and -not (Test-Path "$ext\com.dropit.ai")) "only Illustrator removed"
    Invoke-Step "Uninstall" ([object[]]($ext.PSObject.BaseObject, $true, $true))
    Assert (-not (Test-Path "$ext\com.dropit.cep")) "panel removed"
    Assert (Test-Path "$ext\other.panel") "other panels stay"
    "Installer test passed ($($want.Count) files)."
} finally { if (Test-Path $ext) { Remove-Item -Recurse -Force $ext } }

if ($Shot) {
    [Windows.Forms.Application]::EnableVisualStyles()
    $window = [Activator]::CreateInstance($form)
    $window.Show(); [Windows.Forms.Application]::DoEvents()
    $bmp = New-Object Drawing.Bitmap $window.Width, $window.Height
    $window.DrawToBitmap($bmp, (New-Object Drawing.Rectangle 0, 0, $window.Width, $window.Height))
    $bmp.Save($Shot); $window.Close()
}
