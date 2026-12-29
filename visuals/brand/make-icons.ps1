# Draws the DROP!T mark (same shapes as mark.svg) into the panel icons and installer\app.ico. Run with powershell.exe.
Add-Type -AssemblyName System.Drawing
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")

function New-Mark([int]$size) {
    $bmp = New-Object Drawing.Bitmap $size, $size
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = "AntiAlias"; $g.PixelOffsetMode = "HighQuality"
    $g.ScaleTransform($size / 256, $size / 256)
    $tile = New-Object Drawing.Drawing2D.GraphicsPath
    $tile.AddArc(0, 0, 108, 108, 180, 90); $tile.AddArc(148, 0, 108, 108, 270, 90)
    $tile.AddArc(148, 148, 108, 108, 0, 90); $tile.AddArc(0, 148, 108, 108, 90, 90); $tile.CloseFigure()
    $g.FillPath((New-Object Drawing.SolidBrush ([Drawing.ColorTranslator]::FromHtml("#1473e6"))), $tile)
    $d = New-Object Drawing.Drawing2D.GraphicsPath # even-odd fill: the second figure is the hole of the D
    $d.AddLine(52, 60, 78, 60); $d.AddBezier(78, 60, 115, 60, 138, 88, 138, 128); $d.AddBezier(138, 128, 138, 168, 115, 196, 78, 196)
    $d.AddLine(78, 196, 52, 196); $d.CloseFigure()
    $d.StartFigure(); $d.AddLine(86, 92, 86, 164); $d.AddBezier(86, 164, 98, 162, 104, 148, 104, 128); $d.AddBezier(104, 128, 104, 108, 98, 94, 86, 92); $d.CloseFigure()
    $g.FillPath([Drawing.Brushes]::White, $d)
    $g.FillPolygon([Drawing.Brushes]::White, [Drawing.Point[]]@((New-Object Drawing.Point 152, 60), (New-Object Drawing.Point 204, 60), (New-Object Drawing.Point 193, 146), (New-Object Drawing.Point 163, 146)))
    $g.FillEllipse([Drawing.Brushes]::White, 159, 159, 38, 38)
    $g.Dispose()
    $ms = New-Object IO.MemoryStream
    $bmp.Save($ms, [Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    , $ms.ToArray()
}

foreach ($folder in "com.dropit.cep\img", "visuals\icons") {
    foreach ($theme in "dark", "light") {
        [IO.File]::WriteAllBytes("$root\$folder\icon-$theme.png", (New-Mark 23))
        [IO.File]::WriteAllBytes("$root\$folder\icon-${theme}_x2.png", (New-Mark 46))
    }
}
[IO.File]::WriteAllBytes("$root\visuals\brand\mark-256.png", (New-Mark 256))

# .ico with PNG images inside
$sizes = 16, 24, 32, 48, 256
$images = $sizes | ForEach-Object { , (New-Mark $_) }
$ico = New-Object IO.MemoryStream
$w = New-Object IO.BinaryWriter $ico
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $w.Write([byte]($sizes[$i] % 256)); $w.Write([byte]($sizes[$i] % 256)); $w.Write([byte]0); $w.Write([byte]0)
    $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$images[$i].Length); $w.Write([uint32]$offset)
    $offset += $images[$i].Length
}
foreach ($png in $images) { $w.Write($png) }
[IO.File]::WriteAllBytes("$root\installer\app.ico", $ico.ToArray())
"Icons made."

# The Mac installer shows this in the lower left corner of its window: the mark with clear space around it.
$back = New-Object Drawing.Bitmap 420, 420
$g = [Drawing.Graphics]::FromImage($back)
$mark = [Drawing.Image]::FromStream((New-Object IO.MemoryStream (, (New-Mark 128))))
$g.DrawImage($mark, 36, 256, 128, 128)
$g.Dispose(); $back.Save("$root\installer\pkg-background.png", [Drawing.Imaging.ImageFormat]::Png); $back.Dispose()
