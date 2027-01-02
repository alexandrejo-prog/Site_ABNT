# Converte .doc → .docx via Word COM (para o round-trip de comparação visual).
# Uso: powershell -NoProfile -ExecutionPolicy Bypass -File convert-doc-to-docx.ps1 -DocPath <in> -DocxPath <out>
param(
  [Parameter(Mandatory = $true)][string]$DocPath,
  [Parameter(Mandatory = $true)][string]$DocxPath
)
$ErrorActionPreference = "Stop"
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
try {
  $doc = $word.Documents.Open((Resolve-Path $DocPath).Path, $false, $true)
  $outDir = Split-Path -Parent -Path $DocxPath
  if (-not (Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
  # 16 = wdFormatDocumentDefault (docx)
  $doc.SaveAs([ref](Join-Path (Resolve-Path $outDir).Path (Split-Path -Leaf $DocxPath)), [ref]16)
  $doc.Close($false)
  if (Test-Path -LiteralPath $DocxPath) { Write-Output "OK:$DocxPath" } else { Write-Output "ERROR:NOT_CREATED"; exit 1 }
} finally {
  $word.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
