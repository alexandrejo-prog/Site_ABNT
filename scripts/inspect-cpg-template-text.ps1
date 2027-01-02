# Texto integral dos parágrafos-chave do template oficial do CPG (leitura).
$templateDir = "C:\Users\User\Desktop\Alexandre\Site_Normas_UFLA\Site_ABNT\docs\Templates_CPG"
$file = Join-Path $templateDir "TemplateResumo_Expandido.aa3a941398f94471bd94.doc"

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
    $doc = $word.Documents.Open($file, $false, $true)
    foreach ($i in @(2,3,6,18,19,25,32,33,42,43,45)) {
        $p = $doc.Paragraphs.Item($i)
        $text = $p.Range.Text.Trim()
        $font = $p.Range.Font.Name
        $size = $p.Range.Font.Size
        $bold = $p.Range.Font.Bold
        $italic = $p.Range.Font.Italic
        $boldStr = if ($bold -eq -1) {"BOLD"} elseif ($bold -eq 0) {"no"} else {"MIXED"}
        $italStr = if ($italic -eq -1) {"ITAL"} elseif ($italic -eq 0) {"no"} else {"MIXED"}
        Write-Output ("===== P{0} font={1} size={2} bold={3} ital={4} =====" -f $i, $font, $size, $boldStr, $italStr)
        Write-Output $text
        Write-Output ""
    }
    $doc.Close([ref]$false)
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
