param([string]$Path, [string]$Out, [int]$Width = 1700, [string]$Lang = 'en-US')
# OCR de um PDF escaneado com o motor do Windows. Separa as duas colunas pela posição das linhas.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$gen = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
$act = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and -not $_.IsGenericMethod -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' })[0]
function Await($op, $t) { $task = $gen.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
function AwaitA($op) { $task = $act.Invoke($null, @($op)); $task.Wait(-1) | Out-Null }
[Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime] | Out-Null
[Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime] | Out-Null
[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime] | Out-Null
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($Lang))
if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }
$file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Path)) ([Windows.Storage.StorageFile])
$doc = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$sb = New-Object System.Text.StringBuilder
for ($i = 0; $i -lt $doc.PageCount; $i++) {
  $page = $doc.GetPage($i)
  $s = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $o.DestinationWidth = $Width
  AwaitA ($page.RenderToStreamAsync($s, $o))
  $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
  $mid = $bmp.PixelWidth / 2
  $rows = foreach ($l in $res.Lines) {
    $w = @($l.Words | ForEach-Object { $_ })
    $n = [int]$w.Length
    if ($n -eq 0) { continue }
    $last = $w[$n - 1]
    $x0 = $w[0].BoundingRect.X; $x1 = $last.BoundingRect.X + $last.BoundingRect.Width
    $col = if ($x0 -lt $mid -and $x1 -gt $mid + 40) { 0 } elseif ($x0 -lt $mid) { 1 } else { 2 }
    [pscustomobject]@{ c = $col; y = $w[0].BoundingRect.Y; t = $l.Text }
  }
  [void]$sb.AppendLine("<<<PAGE $($i + 1)>>>")
  # linhas que cruzam o meio (títulos largos) vêm na ordem da altura junto da coluna esquerda
  foreach ($r in ($rows | Sort-Object @{ e = { if ($_.c -eq 2) { 1 } else { 0 } } }, y)) { [void]$sb.AppendLine($r.t) }
  $page.Dispose(); $bmp.Dispose()
  if ($i % 20 -eq 19) { [System.IO.File]::WriteAllText($Out, $sb.ToString(), [System.Text.Encoding]::UTF8) }
}
[System.IO.File]::WriteAllText($Out, $sb.ToString(), [System.Text.Encoding]::UTF8)
"ok $($doc.PageCount) $Out"
