# Extrai formatação do template oficial do CPG (Resumo Expandido) — leitura, sem salvar.
$templateDir = "C:\Users\User\Desktop\Alexandre\Site_Normas_UFLA\Site_ABNT\docs\Templates_CPG"
$file = Join-Path $templateDir "TemplateResumo_Expandido.aa3a941398f94471bd94.doc"

$word = New-Object -ComObject Word.Application
$word.Visible = $false
try {
    $doc = $word.Documents.Open($file, $false, $true)  # ReadOnly
    $ps = $doc.PageSetup
    Write-Output ("MARGINS cm: T=" + [Math]::Round($ps.TopMargin / 28.35, 2) + " B=" + [Math]::Round($ps.BottomMargin / 28.35, 2) + " L=" + [Math]::Round($ps.LeftMargin / 28.35, 2) + " R=" + [Math]::Round($ps.RightMargin / 28.35, 2))
    Write-Output ("PAGE pt: " + $ps.PageWidth + " x " + $ps.PageHeight)
    Write-Output ("PARAGRAPHS: " + $doc.Paragraphs.Count)

    $count = [Math]::Min($doc.Paragraphs.Count, 45)
    for ($i = 1; $i -le $count; $i++) {
        $p = $doc.Paragraphs.Item($i)
        $text = $p.Range.Text.Trim()
        $font = $p.Range.Font.Name
        $size = $p.Range.Font.Size
        $bold = $p.Range.Font.Bold
        $italic = $p.Range.Font.Italic
        $align = $p.Alignment
        $lineRule = $p.LineSpacingRule
        $before = $p.SpaceBefore
        $after = $p.SpaceAfter
        $firstLine = $p.FirstLineIndent
        $alignStr = switch ($align) { 0 {"Left"} 1 {"Center"} 2 {"Right"} 3 {"Justify"} default {"?$align"} }
        $boldStr = if ($bold -eq -1) {"BOLD"} elseif ($bold -eq 0) {"no"} else {"MIXED"}
        $italStr = if ($italic -eq -1) {"ITAL"} elseif ($italic -eq 0) {"no"} else {"MIXED"}
        $line = if ($text.Length -gt 0) { $text.Substring(0, [Math]::Min($text.Length, 70)) } else { "(empty)" }
        Write-Output ("P{0:d3} align={1} font={2} size={3} bold={4} ital={5} lineRule={6} before={7} after={8} fl={9} | {10}" -f $i, $alignStr, $font, $size, $boldStr, $italStr, $lineRule, $before, $after, $firstLine, $line)
    }

    # Bordas da tabela do template (se houver)
    if ($doc.Tables.Count -gt 0) {
        $t = $doc.Tables.Item(1)
        $tb = $t.Borders
        Write-Output ("TABLE lines: " + $t.Rows.Count)
        foreach ($side in @(-1,-2,-3,-4,-5,-6)) {
            $b = $tb.Item($side)
            Write-Output ("BORDER side=" + $side + " enabled=" + $b.Enable + " style=" + $b.LineStyle + " weight=" + $b.LineWidth)
        }
    } else {
        Write-Output "TABLES: 0"
    }
    $doc.Close([ref]$false)
} finally {
    $word.Quit()
    [System.Runtime.InteropServices.Marshal]::ReleaseComObject($word) | Out-Null
}
