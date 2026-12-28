param(
    [Parameter(Mandatory)][string[]]$Images,
    [Parameter(Mandatory)][string]$Preview,
    [string[]]$References
)

# Render a comparison sheet only. The source PNGs are never written.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Preview)
if (Test-Path -LiteralPath $target) { throw "Preview exists: $target" }
$paired = $PSBoundParameters.ContainsKey('References')
if ($paired -and $Images.Count -ne $References.Count) { throw 'Supply one reference per result.' }
$columns = if ($paired) { [Math]::Min(2,$Images.Count) } else { [Math]::Min(4,$Images.Count) }
$cell = if ($paired) { 640 } else { 320 }
$rows = [Math]::Ceiling($Images.Count / $columns)
$sheet = [Drawing.Bitmap]::new(($cell * $columns), (672 * $rows))
$graphics = [Drawing.Graphics]::FromImage($sheet)
function Draw-PortraitReview {
    param($Bitmap, $Center, $Top)
    foreach ($size in 300,112) {
        $height = if ($size -eq 300) { 450 } else { 160 }
        $scale = [Math]::Min($size / $Bitmap.Width, $height / $Bitmap.Height)
        $cy = if ($size -eq 300) { 240 } else { 576 }
        $width = $Bitmap.Width * $scale
        $height = $Bitmap.Height * $scale
        $rect = [Drawing.RectangleF]::new($Center-$width/2, $Top+$cy-$height/2, $width, $height)
        $graphics.DrawImage($Bitmap, $rect)
    }
}
try {
    $graphics.Clear([Drawing.Color]::FromArgb(52, 47, 44))
    $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $index = 0
    foreach ($path in $Images) {
        $left = ($index % $columns) * $cell
        $top = [Math]::Floor($index / $columns) * 672
        $graphics.FillRectangle([Drawing.Brushes]::OldLace, $left, ($top+480), $cell, 192)
        if ($paired) {
            $ref = [Drawing.Bitmap]::new((Resolve-Path -LiteralPath $References[$index]).Path)
            try { Draw-PortraitReview $ref ($left+160) $top } finally { $ref.Dispose() }
            $graphics.FillRectangle([Drawing.Brushes]::DimGray, $left, $top, 2, 672)
        }
        $img = [Drawing.Bitmap]::new((Resolve-Path -LiteralPath $path).Path)
        try {
            $w = $img.Width
            $h = $img.Height
            $corners = @($img.GetPixel(0,0).A, $img.GetPixel($w-1,0).A,
                         $img.GetPixel(0,$h-1).A, $img.GetPixel($w-1,$h-1).A)
            $margins = foreach ($side in 'Left','Top','Right','Bottom') {
                $vertical = $side -in 'Left','Right'
                $depth = if ($vertical) { $w } else { $h }
                $length = if ($vertical) { $h } else { $w }
                $limit = [Math]::Ceiling($depth * 0.03)
                :scan for ($i=0; $i -lt $limit; $i++) {
                    $p = if ($side -in 'Right','Bottom') { $depth-1-$i } else { $i }
                    for ($j=0; $j -lt $length; $j++) {
                        $pixel = if ($vertical) { $img.GetPixel($p,$j) } else { $img.GetPixel($j,$p) }
                        if ($pixel.A -ge 128) { break scan }
                    }
                }
                if ($i -eq $limit) { 'ok' } else { "$i" }
            }
            Draw-PortraitReview $img ($left+$cell-160) $top
            $status = if (($corners | Measure-Object -Maximum).Maximum -ge 128) { 'opaque-corner' }
                elseif ($margins -contains '0') { 'inspect-crop' }
                elseif ($margins -ne 'ok') { 'tight' }
                else { 'clear' }
            [pscustomobject]@{ File=$path; Size="${w}x${h}"; CornerAlpha=$corners -join ','; MarginLTRB=$margins -join ','; Edge=$status }
            $index++
        } finally { $img.Dispose() }
    }
    $sheet.Save($target, [Drawing.Imaging.ImageFormat]::Png)
} finally {
    $graphics.Dispose()
    $sheet.Dispose()
}
