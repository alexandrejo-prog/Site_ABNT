/**
 * Auditoria do DOCX ENTREGUE em disco (target) contra o checklist de 70 itens
 * CPG/UFLA — espelha os checks de tests/ooxml/cpg-norms-all.test.ts, mas lê o
 * arquivo final em vez de gerar um novo.
 *
 * Uso: node scripts/ufla-compliance/audit-target-docx.mjs [caminho-docx]
 * Saída: console + artifacts/ufla-compliance/target-docx-audit.json
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..", "..");
const DEFAULT_TARGET = "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx";
const targetPath = resolve(ROOT, process.argv[2] ?? DEFAULT_TARGET);

const TWIPS_PER_CM = 567;

function extractParagraphs(xml) {
  const paragraphs = xml.split(/<w:p[ >]/).slice(1);
  return paragraphs
    .map((p, i) => {
      const texts = [];
      const runs = p.split(/<w:t[^>]*>/);
      for (let j = 1; j < runs.length; j++) {
        const t = runs[j].split(/<\/w:t>/)[0];
        if (t) texts.push(t);
      }
      const text = texts.join("");
      const isCentered = /w:val="center"/.test(p);
      const isLeft = /w:val="left"/.test(p);
      const isBoth = /w:val="both"/.test(p);
      const align = isCentered ? "center" : isBoth ? "both" : isLeft ? "left" : "other";
      // w:val="false"/"0" significa EXPLICITAMENTE sem negrito/itálico.
      const tagEnabled = (xmlFragment, tag) =>
        [...xmlFragment.matchAll(new RegExp(`<${tag}(?:Cs)?([^>]*)/>`, "g"))].some((m) => {
          const attrs = m[1] ?? "";
          return !/w:val="(?:false|0|off)"/i.test(attrs);
        });
      const bold = tagEnabled(p, "w:b");
      const italic = tagEnabled(p, "w:i");
      const fonts = [...new Set([...p.matchAll(/w:ascii="([^"]+)"/g)].map((m) => m[1]))];
      const sizes = [...new Set([...p.matchAll(/<w:sz[^>]*w:val="(\d+)"/g)].map((m) => parseInt(m[1]) / 2))];
      const styles = [...new Set([...p.matchAll(/<w:pStyle w:val="([^"]+)"/g)].map((m) => m[1]))];
      return { index: i, text, align, bold, italic, fonts, sizes, styles };
    })
    .filter((p) => p.text.trim());
}

function extractMargins(xml) {
  const match = xml.match(/<w:pgMar[^>]*top="(\d+)"[^>]*right="(\d+)"[^>]*bottom="(\d+)"[^>]*left="(\d+)"/);
  if (!match) return null;
  return {
    top: parseInt(match[1]) / TWIPS_PER_CM,
    right: parseInt(match[2]) / TWIPS_PER_CM,
    bottom: parseInt(match[3]) / TWIPS_PER_CM,
    left: parseInt(match[4]) / TWIPS_PER_CM,
  };
}

async function main() {
  const buf = readFileSync(targetPath);
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file("word/document.xml").async("string");
  const paragraphs = extractParagraphs(xml);
  const margins = extractMargins(xml);
  const mediaCount = Object.keys(zip.files).filter((f) => f.startsWith("word/media/") && zip.files[f].dir === false).length;
  const drawingCount = (xml.match(/<w:drawing/g) || []).length;
  const tableCount = (xml.match(/<w:tbl[ >]/g) || []).length;

  const checks = [];
  const add = (id, category, status, detail) => checks.push({ id, category, status, detail });

  // ===== Estrutura (1-6) =====
  add("1", "Estrutura", paragraphs.some((p) => /capa\s+uf/i.test(p.text) || /nota\s+descritiva/i.test(p.text)) ? "FAIL" : "PASS", "Sem capa");
  add("2", "Estrutura", paragraphs.some((p) => /folha\s+de\s+rosto/i.test(p.text)) ? "FAIL" : "PASS", "Sem folha de rosto");
  add("3", "Estrutura", paragraphs.some((p) => p.text.trim().toUpperCase() === "SUMÁRIO") ? "FAIL" : "PASS", "Sem sumário");
  add("4", "Estrutura", /<w:hdr/.test(xml) ? "FAIL" : "PASS", "Sem cabeçalho");
  add("5", "Estrutura", /<w:ftr/.test(xml) ? "FAIL" : "PASS", "Sem rodapé");
  add("6", "Estrutura", /w:fldChar.*w:fldCharType="begin".*pgNum/.test(xml) ? "FAIL" : "PASS", "Sem numeração de página");

  // ===== Título (7-10) =====
  const title = paragraphs[0];
  add("7", "Título", title && title.text === title.text.toUpperCase() ? "PASS" : "FAIL", title?.text.slice(0, 60) ?? "ausente");
  add("8", "Título", title?.align === "center" ? "PASS" : "FAIL", `align=${title?.align}`);
  add("9", "Título", title?.bold === true ? "PASS" : "FAIL", `bold=${title?.bold}`);
  add("10", "Título", title?.sizes.includes(16) ? "PASS" : "FAIL", `sizes=${title?.sizes.join("/")}`);

  // ===== Resumo/Abstract (11-16) =====
  const resumo = paragraphs.find((p) => /^Resumo\./i.test(p.text));
  const abstractP = paragraphs.find((p) => /^Abstract\./i.test(p.text));
  add("11", "Resumo/Abstract", resumo ? "PASS" : "FAIL", resumo ? "presente" : "ausente");
  add("12", "Resumo/Abstract", abstractP ? "PASS" : "FAIL", abstractP ? "presente" : "ausente");
  add("13", "Resumo/Abstract", resumo?.italic === true ? "PASS" : "FAIL", `italic=${resumo?.italic}`);
  add("14", "Resumo/Abstract", abstractP?.italic === true ? "PASS" : "FAIL", `italic=${abstractP?.italic}`);
  add("15", "Resumo/Abstract", paragraphs.some((p) => /Palavras-chave:/i.test(p.text)) ? "PASS" : "FAIL", "Palavras-chave");
  add("16", "Resumo/Abstract", paragraphs.some((p) => /^Keywords:/i.test(p.text)) ? "PASS" : "FAIL", "Keywords");

  // ===== Autores e Afiliações (17-20) =====
  const authorPara = paragraphs.find((p) => /Oliveira/.test(p.text));
  add("17", "Autores", authorPara && /,\s/.test(authorPara.text) ? "PASS" : "FAIL", authorPara?.text.slice(0, 70));
  add("18", "Autores", authorPara && /[¹²³⁴]/.test(authorPara.text) ? "PASS" : "FAIL", "sobrescritos");
  add("19", "Autores", authorPara && !/\w\d[,\s]/.test(authorPara.text) ? "PASS" : "FAIL", "sem numeração grudada");
  add("20", "Autores", paragraphs.some((p) => /Caixa Postal 3037/.test(p.text)) ? "PASS" : "FAIL", "Caixa Postal");

  // ===== Margens (21-24) =====
  add("21", "Margens", margins && Math.abs(margins.top - 3.5) < 0.05 ? "PASS" : "FAIL", `top=${margins?.top}`);
  add("22", "Margens", margins && Math.abs(margins.bottom - 1.7) < 0.05 ? "PASS" : "FAIL", `bottom=${margins?.bottom}`);
  add("23", "Margens", margins && Math.abs(margins.left - 3.0) < 0.05 ? "PASS" : "FAIL", `left=${margins?.left}`);
  add("24", "Margens", margins && Math.abs(margins.right - 3.0) < 0.05 ? "PASS" : "FAIL", `right=${margins?.right}`);

  // ===== Fontes (25-28) =====
  // Exclui parágrafos centralizados (afiliações, legendas, emails) — corpo real.
  const bodyPara = paragraphs.find((p) => !p.bold && p.align !== "center" && p.text.length > 100 && !/Abstract|Resumo|Keywords|Palavras|Figura|Quadro|Fonte|REFERÊNCIAS/i.test(p.text));
  add("25", "Fontes", bodyPara && bodyPara.fonts.some((f) => /Times/i.test(f)) && bodyPara.sizes.includes(12) ? "PASS" : "FAIL", `fonts=${bodyPara?.fonts.join("/")} sizes=${bodyPara?.sizes.join("/")}`);
  const fig = paragraphs.find((p) => /Figura 1/.test(p.text));
  add("26", "Fontes", fig && fig.fonts.some((f) => /Helvetica/i.test(f)) && fig.sizes.includes(10) ? "PASS" : "FAIL", `fonts=${fig?.fonts.join("/")}`);
  const quad = paragraphs.find((p) => /Quadro 1/.test(p.text));
  add("27", "Fontes", quad && quad.fonts.some((f) => /Helvetica/i.test(f)) && quad.sizes.includes(10) ? "PASS" : "FAIL", `fonts=${quad?.fonts.join("/")}`);
  const source = paragraphs.find((p) => /^Fonte:/.test(p.text));
  add("28", "Fontes", source && source.fonts.some((f) => /Helvetica/i.test(f)) && source.sizes.includes(10) ? "PASS" : "FAIL", `fonts=${source?.fonts.join("/")}`);

  // ===== Figura 1 (29-37) =====
  const figIdx = paragraphs.findIndex((p) => /Figura 1/.test(p.text));
  const sourceAfterFigIdx = paragraphs.findIndex((p, i) => i > figIdx && /^Fonte:/.test(p.text));
  add("29", "Figura 1", figIdx >= 0 && sourceAfterFigIdx > figIdx ? "PASS" : "FAIL", `figIdx=${figIdx} sourceIdx=${sourceAfterFigIdx}`);
  add("30", "Figura 1", fig?.align === "center" ? "PASS" : "FAIL", `align=${fig?.align}`);
  add("31", "Figura 1", fig?.fonts.some((f) => /Helvetica/i.test(f)) ? "PASS" : "FAIL", "Helvetica");
  add("32", "Figura 1", /w:p[ >][^]*?w:val="center"[^]*?w:drawing/.test(xml) || /w:drawing[^]*?w:val="center"/.test(xml) ? "PASS" : "FAIL", "imagem centralizada");
  const extentMatch = xml.match(/wp:extent[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
  if (extentMatch) {
    const cx = parseInt(extentMatch[1]);
    const cy = parseInt(extentMatch[2]);
    add("33", "Figura 1", cx < cy ? "PASS" : "FAIL", `cx=${cx} cy=${cy} (retrato preservado)`);
    add("34", "Figura 1", cx / 360000 <= 15 ? "PASS" : "FAIL", `largura=${(cx / 360000).toFixed(2)}cm`);
    add("68", "Bônus", cx / cy < 1 ? "PASS" : "FAIL", `ratio=${(cx / cy).toFixed(3)}`);
  } else {
    add("33", "Figura 1", "WARN", "sem wp:extent");
    add("34", "Figura 1", "WARN", "sem wp:extent");
    add("68", "Bônus", "WARN", "sem wp:extent");
  }
  add("35", "Figura 1", sourceAfterFigIdx > figIdx ? "PASS" : "FAIL", "fonte abaixo");
  const figSource = paragraphs.find((p, i) => i > figIdx && /^Fonte:/.test(p.text));
  add("36", "Figura 1", figSource?.align === "center" ? "PASS" : "FAIL", `align=${figSource?.align}`);
  add("37", "Figura 1", figSource?.fonts.some((f) => /Helvetica/i.test(f)) ? "PASS" : "FAIL", "Helvetica");

  // ===== Quadro 1 (38-45) =====
  const quadIdx = paragraphs.findIndex((p) => /Quadro 1/.test(p.text));
  add("38", "Quadro", quadIdx >= 0 ? "PASS" : "FAIL", `índice=${quadIdx}`);
  add("39", "Quadro", quad?.align === "center" ? "PASS" : "FAIL", `align=${quad?.align}`);
  add("40", "Quadro", quad?.fonts.some((f) => /Helvetica/i.test(f)) ? "PASS" : "FAIL", "Helvetica");
  add("41", "Quadro", xml.includes("w:tbl") ? "PASS" : "FAIL", `tabelas=${tableCount}`);
  // Bordas fechadas no Quadro (Manual UFLA §3.2.10 / UFLA_RULES.implementedRules)
  const tblBordersMatch = xml.match(/<w:tbl>([\s\S]*?)<\/w:tbl>/);
  const quadroBorders = tblBordersMatch?.[1]?.match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/)?.[0] ?? "";
  const sideOpen = (tag) => new RegExp(`<${tag} w:val="none"`).test(quadroBorders);
  const quadroClosed = quadroBorders.length > 0 && !sideOpen("w:left") && !sideOpen("w:right") && !sideOpen("w:insideV");
  add("41b", "Quadro", quadroClosed ? "PASS" : "FAIL", `bordas fechadas (left/right/insideV single): ${quadroClosed}`);
  const tableMatch = xml.match(/<w:tbl>([\s\S]*?)<\/w:tbl>/);
  let cellCenteredOk = false;
  if (tableMatch) {
    const cellParagraphs = tableMatch[1].split(/<w:p[ >]/).slice(1);
    cellCenteredOk = cellParagraphs.slice(0, 6).every((p) => p.includes('w:val="center"'));
  }
  add("42", "Quadro", cellCenteredOk ? "PASS" : "FAIL", "células centralizadas");
  const sourceAfterQuadIdx = paragraphs.findIndex((p, i) => i > quadIdx && /^Fonte:/.test(p.text));
  add("43", "Quadro", sourceAfterQuadIdx > quadIdx ? "PASS" : "FAIL", "fonte abaixo");
  const quadSource = paragraphs.find((p, i) => i > quadIdx && /^Fonte:/.test(p.text));
  add("44", "Quadro", quadSource?.align === "center" ? "PASS" : "FAIL", `align=${quadSource?.align}`);
  add("45", "Quadro", quadSource?.fonts.some((f) => /Helvetica/i.test(f)) ? "PASS" : "FAIL", "Helvetica");

  // ===== Seções (46-50) =====
  const intro = paragraphs.find((p) => /1\s+INTRODUÇÃO/i.test(p.text));
  add("46", "Seções", intro?.bold === true ? "PASS" : "FAIL", intro?.text);
  const percurso = paragraphs.find((p) => /2\.?\s+PERCURSO/i.test(p.text));
  add("47", "Seções", percurso?.bold === true ? "PASS" : "FAIL", percurso?.text);
  const resultados = paragraphs.find((p) => /3\.?\s+RESULTADOS/i.test(p.text));
  add("48", "Seções", resultados?.bold === true ? "PASS" : "FAIL", resultados?.text);
  const consideracoes = paragraphs.find((p) => /4\.?\s+CONSIDERAÇÕES/i.test(p.text));
  add("49", "Seções", consideracoes?.bold === true ? "PASS" : "FAIL", consideracoes?.text);
  const headings = paragraphs.filter((p) => p.bold && p.text.length < 80 && /^\d/.test(p.text));
  add("50", "Seções", headings.every((h) => h.align === "left") ? "PASS" : "FAIL", headings.map((h) => `${h.text.slice(0, 25)}:${h.align}`).join("; "));

  // ===== Referências (51-57) =====
  const refTitle = paragraphs.find((p) => /^REFERÊNCIAS$/i.test(p.text));
  add("51", "Referências", refTitle?.align === "left" ? "PASS" : "FAIL", `align=${refTitle?.align}`);
  add("52", "Referências", refTitle?.text === "REFERÊNCIAS" ? "PASS" : "FAIL", refTitle?.text);
  add("53", "Referências", refTitle?.bold === true ? "PASS" : "FAIL", `bold=${refTitle?.bold}`);
  const refIdx = paragraphs.findIndex((p) => /^REFERÊNCIAS$/i.test(p.text));
  add("54", "Referências", paragraphs[refIdx + 1]?.align === "left" ? "PASS" : "FAIL", `align=${paragraphs[refIdx + 1]?.align}`);
  add("55", "Referências", xml.includes('w:line="240"') ? "PASS" : "FAIL", "espaçamento simples 240");
  // Espaço simples em branco entre referências (Manual §25.1.6)
  if (refIdx >= 0 && paragraphs[refIdx + 1]) {
    const refParasRaw = xml.split(/<w:p[ >]/).slice(1);
    // localiza o parágrafo da 1ª referência e verifica w:after="240"
    let firstRefPara = "";
    for (const rp of refParasRaw) {
      const texts = [];
      const runs = rp.split(/<w:t[^>]*>/);
      for (let j = 1; j < runs.length; j++) texts.push(runs[j].split(/<\/w:t>/)[0] || "");
      if (texts.join("").includes(paragraphs[refIdx + 1].text.slice(0, 30))) { firstRefPara = rp; break; }
    }
    add("55b", "Referências", /w:after="240"/.test(firstRefPara) ? "PASS" : "FAIL", 'espaço em branco entre referências (w:after="240")');
  }
  const refAuler = paragraphs.find((p) => /AULER/.test(p.text));
  add("56", "Referências", refAuler?.bold === true ? "PASS" : "FAIL", `bold=${refAuler?.bold}`);
  const refCellard = paragraphs.find((p) => /CELLARD/.test(p.text));
  add("57", "Referências", refCellard?.italic === true ? "PASS" : "FAIL", `italic=${refCellard?.italic}`);

  // ===== Extensão (58-59) =====
  add("58", "Extensão", paragraphs.length >= 40 && paragraphs.length <= 100 ? "PASS" : "FAIL", `parágrafos=${paragraphs.length}`);
  add("59", "Extensão", bodyPara?.align === "both" ? "PASS" : "FAIL", `align=${bodyPara?.align} (corpo real, não afiliação)`);

  // ===== Emails e Programas (60-66) =====
  add("60", "Emails", paragraphs.some((p) => /alexandre@ufla\.br/.test(p.text)) ? "PASS" : "FAIL", "emails presentes");
  add("61", "Emails", paragraphs.some((p) => /^Emails?:/i.test(p.text)) ? "PASS" : "FAIL", "prefixo Emails:");
  add("62", "Emails", paragraphs.some((p) => /Programa de Pós-Graduação/.test(p.text)) ? "PASS" : "FAIL", "programa listado");
  add("63", "Emails", paragraphs.some((p) => /[³⁴]\s+(Departamento|Programa)/.test(p.text)) ? "PASS" : "FAIL", "afiliação ³⁴");
  add("64", "Emails", paragraphs.some((p) => /Caixa Postal 3037/.test(p.text)) ? "PASS" : "FAIL", "Caixa Postal 3037");
  add("65", "Emails", paragraphs.some((p) => /37200-000/.test(p.text)) ? "PASS" : "FAIL", "CEP");
  add("66", "Emails", paragraphs.some((p) => /Universidade Federal de Lavras/.test(p.text)) ? "PASS" : "FAIL", "UFLA");

  // ===== Bônus (67-70) =====
  add("67", "Bônus", abstractP ? (abstractP.text.startsWith(">") ? "FAIL" : "PASS") : "FAIL", "abstract sem citação");
  add("69", "Bônus", authorPara && authorPara.text.includes("Oliveira") && authorPara.text.includes("Ferreira") ? "PASS" : "FAIL", "nomes originais");
  add("70", "Bônus", paragraphs.length >= 30 ? "PASS" : "FAIL", `parágrafos=${paragraphs.length}`);

  // ===== Extras UFLA (além dos 70) =====
  const nonTimes = paragraphs.filter((p) => p.fonts.length && !p.fonts.every((f) => /Times|Helvetica|Courier/i.test(f)));
  add("X1", "Extra", nonTimes.length === 0 ? "PASS" : "FAIL", `fontes inesperadas: ${[...new Set(nonTimes.flatMap((p) => p.fonts))].join("/") || "nenhuma"}`);
  const emailPara = paragraphs.find((p) => /^Emails?:/i.test(p.text));
  add("X2", "Extra", emailPara && emailPara.fonts.some((f) => /Courier/i.test(f)) ? "PASS" : "FAIL", `emails em Courier New 10: ${emailPara?.fonts.join("/")}`);

  const counts = { PASS: 0, FAIL: 0, WARN: 0 };
  for (const c of checks) counts[c.status] = (counts[c.status] ?? 0) + 1;

  const report = {
    timestamp: new Date().toISOString(),
    target: targetPath,
    sizeBytes: buf.length,
    paragraphs: paragraphs.length,
    mediaCount,
    drawingCount,
    tableCount,
    margins,
    summary: counts,
    checks,
    failures: checks.filter((c) => c.status === "FAIL"),
  };

  mkdirSync(join(ROOT, "artifacts", "ufla-compliance"), { recursive: true });
  writeFileSync(join(ROOT, "artifacts", "ufla-compliance", "target-docx-audit.json"), JSON.stringify(report, null, 2));

  console.log("=".repeat(72));
  console.log(`AUDITORIA DO DOCX EM DISCO — ${process.argv[2] ?? DEFAULT_TARGET}`);
  console.log("=".repeat(72));
  console.log(`Parágrafos: ${paragraphs.length} | Imagens: ${mediaCount} | Tabelas: ${tableCount}`);
  console.log(`Margens (cm): top=${margins?.top} bottom=${margins?.bottom} left=${margins?.left} right=${margins?.right}`);
  console.log(`\nRESULTADO: ${counts.PASS} PASS | ${counts.FAIL} FAIL | ${counts.WARN} WARN (de ${checks.length} checks)\n`);
  for (const c of checks) {
    const icon = c.status === "PASS" ? "✓" : c.status === "WARN" ? "⚠" : "✗";
    console.log(`${icon} [${c.status}] #${c.id} (${c.category}): ${c.detail}`);
  }
  console.log(`\nJSON: artifacts/ufla-compliance/target-docx-audit.json`);
  if (counts.FAIL > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
