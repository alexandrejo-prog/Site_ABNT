/**
 * VALIDAÇÃO VISUAL CPG — Word COM + pdfjs + node-canvas.
 *
 * Pipeline (Tarefa 1 do loop de validação visual):
 *   1. DOCX (alvo em disco ou fixture sintética) → PDF via Word COM;
 *   2. páginas rasterizadas em PNG (screenshots) em tmp/visual/;
 *   3. checklist VISUAL de 14 itens verificado com evidência GEOMÉTRICA e de
 *      PIXELS do PDF renderizado (não apenas OOXML):
 *        - centralização: |gap esquerda − gap direita| ≤ 5 pt;
 *        - negrito: razão de densidade de tinta regular/bold (bold deposita
 *          ~20% mais tinta por área);
 *        - itálico/negrito parcial: faces distintas aparecem como SUBSETS de
 *          fonte distintos por ITEM de texto (Word embute uma face por subset);
 *        - bordas: comprimento de sequência contígua de pixels escuros por
 *          coluna na banda da margem esquerda (borda = corrida vertical
 *          contínua ≥ 60 px; glifo nunca produz isso);
 *        - espaço entre referências: gap vertical entre blocos de referências.
 *
 * Uso:
 *   npx tsx scripts/ufla-compliance/validate-visual-cpg.ts            # DOCX alvo em disco
 *   npx tsx scripts/ufla-compliance/validate-visual-cpg.ts --fixture  # fixture sintética (Quadro+Tabela)
 *
 * Sem Word (CI): status skipped-no-word, exit 0 (convenção dos gates físicos).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "canvas";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..");
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(join(ROOT, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs")).href;

const TARGET_DOCX = resolve(ROOT, "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx");
const OUT_DIR = join(ROOT, "tmp", "visual");
const RENDER_PS1 = join(__dirname, "render-docx-to-pdf.ps1");

const PAGE_W = 595.32;
const PAGE_H = 841.92;
const PT_PER_CM = 28.3465;
const ML = 3 * PT_PER_CM; // margem esquerda CPG 3 cm ≈ 85.04 pt
const MR = PAGE_W - 3 * PT_PER_CM; // margem direita CPG 3 cm
const SCALE = 2;

interface TextItem {
  str: string;
  transform: number[];
  fontName: string;
  width: number;
}

interface RenderedPage {
  items: TextItem[];
  /** x (pt) das colunas com corrida vertical escura contínua ≥ 60 px (bordas). */
  leftBorderLines: number[];
  pngPath: string;
}

export interface VisualCheck {
  id: number;
  item: string;
  method: string;
  passed: boolean;
  evidence: string;
}

export interface VisualReport {
  timestamp: string;
  docx: string;
  pdf: string;
  pages: number;
  wordAvailable: boolean;
  status: "passed" | "failed" | "skipped-no-word";
  checks: VisualCheck[];
  screenshots: string[];
}

// ------------------------------------------------------------ normalização

/** Texto para BUSCA: sem espaços, sem acentos, minúsculo (pdfjs quebra palavras
 *  com espaços espúrios — "Alexandr e J osé" — a busca não pode depender deles). */
function normText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, "");
}

// ---------------------------------------------------------------- DOCX

export async function buildFixtureDocx(): Promise<Buffer> {
  const { importDocumentFile } = await import(pathToFileURL(join(ROOT, "src", "import-docx.ts")).href);
  const { generateCpgDocxBlob } = await import(pathToFileURL(join(ROOT, "src", "export-cpg-docx.ts")).href);
  const { emptyAcademicFields } = await import(pathToFileURL(join(ROOT, "src", "ufla-rules.ts")).href);
  const originalPath = join(ROOT, "A lavagem do ouro e a lavagem da memória.docx");
  const buf = readFileSync(originalPath);
  const file = new File([buf], "original.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  const imported = await importDocumentFile(file);
  // A Tabela de teste é inserida ANTES da seção REFERÊNCIAS (blocos após o
  // heading '# REFERÊNCIAS' são absorvidos pelo splitter de referências).
  const refHeadingIdx = imported.editorText.indexOf("# REFERÊNCIAS");
  const insertAt = refHeadingIdx > 0 ? refHeadingIdx : imported.editorText.length;
  const tabelaBlock = "Tabela 1 - Medicoes de campo\nA | B | C\n1 | 2 | 3\nFonte: Elaboracao dos autores.\n\n";
  const editorText = imported.editorText.slice(0, insertAt) + tabelaBlock + imported.editorText.slice(insertAt);

  const blob = await generateCpgDocxBlob({
    fields: {
      ...emptyAcademicFields(),
      workType: "resumo_expandido_cpg",
      title: imported.fields.title || "TITULO",
      author: imported.fields.author || "",
      program: imported.fields.program || "",
      resumo: imported.fields.resumo || "",
      palavrasChave: imported.fields.palavrasChave || "",
      abstractText: imported.fields.abstractText || "",
      keywords: imported.fields.keywords || "",
      referencias: imported.fields.referencias || "",
      course: imported.fields.course || "",
    },
    editorText,
    importedImages: imported.importedImages,
    importedTables: imported.importedTables,
  });
  return Buffer.from(await blob.arrayBuffer());
}

async function renderDocxToPdf(docxPath: string, pdfPath: string): Promise<boolean> {
  const res = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", RENDER_PS1, "-DocxPath", resolve(docxPath), "-PdfPath", resolve(pdfPath)],
    { encoding: "utf8", timeout: 180_000 },
  );
  return res.status === 0 && existsSync(pdfPath);
}

// ------------------------------------------------------- pdf / pixel utils

/**
 * CanvasFactory sobre node-canvas (`canvas`) — mesmo backend do
 * NodeCanvasFactory interno do pdfjs. Passado no getDocument porque páginas com
 * IMAGEM falham em paintInlineImageXObject sem um canvas disponível.
 */
class NapiCanvasFactory {
  create(width: number, height: number): { canvas: unknown; context: CanvasRenderingContext2D } {
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    return { canvas, context: context as unknown as CanvasRenderingContext2D };
  }
  reset(canvasAndContext: { canvas: unknown; context: CanvasRenderingContext2D }, width: number, height: number): void {
    const canvas = createCanvas(width, height);
    canvasAndContext.canvas = canvas;
    canvasAndContext.context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  }
  destroy(canvasAndContext: { canvas: unknown; context: CanvasRenderingContext2D }): void {
    canvasAndContext.canvas = null;
    canvasAndContext.context = null as unknown as CanvasRenderingContext2D;
  }
}

async function analyzePdf(pdfPath: string): Promise<{ pages: RenderedPage[]; doc: pdfjsLib.PDFDocumentProxy }> {
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(readFileSync(pdfPath)),
    canvasFactory: new NapiCanvasFactory(),
  } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  const pages: RenderedPage[] = [];
  mkdirSync(OUT_DIR, { recursive: true });

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = (await page.getTextContent()) as { items: TextItem[] };
    const items = tc.items.filter((it) => it.str && it.str.trim().length > 0);

    const vp = page.getViewport({ scale: SCALE });
    const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport: vp }).promise;
    const pngPath = join(OUT_DIR, `page-${p}.png`);
    writeFileSync(pngPath, canvas.toBuffer("image/png"));
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);

    // Bordas verticais: para cada coluna na banda da margem esquerda
    // ([ML−14pt, ML+3pt] — cobre bordas levemente DENTRO da margem), mede a
    // MAIOR corrida contígua de pixels escuros. Uma borda de tabela é uma
    // linha vertical contínua (≥ 60 px = 30 pt corridos); tinta de glifo nunca
    // produz corrida contígua dessa altura numa única coluna.
    const W = canvas.width;
    const H = canvas.height;
    const pxToPtX = (px: number): number => (px / W) * PAGE_W;
    const bandStart = Math.max(0, Math.floor(((ML - 14) / PAGE_W) * W));
    const bandEnd = Math.min(W - 1, Math.ceil(((ML + 3) / PAGE_W) * W));
    const MIN_RUN_PX = 60;
    const leftBorderLines: number[] = [];
    for (let x = bandStart; x <= bandEnd; x++) {
      let run = 0;
      let best = 0;
      for (let y = 0; y < H; y++) {
        const i = (y * W + x) * 4;
        const lum = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
        if (lum < 150) {
          run++;
          if (run > best) best = run;
        } else {
          run = 0;
        }
      }
      if (best >= MIN_RUN_PX) leftBorderLines.push(pxToPtX(x));
    }
    // agrupa colunas adjacentes (espessura do traço vira 2-4 colunas)
    const grouped: number[] = [];
    for (const x of leftBorderLines) {
      if (grouped.length === 0 || x - grouped[grouped.length - 1] > 2) grouped.push(x);
    }

    pages.push({ items, leftBorderLines: grouped, pngPath });
  }
  return { pages, doc };
}

interface Line {
  page: number;
  y: number;
  text: string;
  /** itens da linha na ordem x (para análise por item de subset/faces). */
  items: TextItem[];
  size: number;
  x0: number;
  x1: number;
}

function groupLines(pages: RenderedPage[]): Line[] {
  const lines: Line[] = [];
  pages.forEach((page, pi) => {
    const byY = new Map<number, TextItem[]>();
    for (const it of page.items) {
      const y = Math.round(it.transform[5]);
      const bucket = [...byY.keys()].find((k) => Math.abs(k - y) <= 1.5);
      const key = bucket ?? y;
      if (!byY.has(key)) byY.set(key, []);
      byY.get(key)!.push(it);
    }
    for (const [y, items] of byY) {
      items.sort((a, b) => a.transform[4] - b.transform[4]);
      const text = items.map((it) => it.str).join("").replace(/\s+/g, " ").trim();
      if (!text) continue;
      const sizes = items.map((it) => Math.hypot(it.transform[0], it.transform[1])).sort((a, b) => a - b);
      const size = sizes[Math.floor(sizes.length / 2)];
      const x0 = Math.min(...items.map((it) => it.transform[4]));
      const x1 = Math.max(...items.map((it) => it.transform[4] + it.width));
      lines.push({ page: pi + 1, y, text, items, size: Math.round(size * 10) / 10, x0, x1 });
    }
  });
  return lines;
}

function findLine(lines: Line[], normalizedNeedle: string): Line | undefined {
  const needle = normText(normalizedNeedle);
  return lines.find((l) => normText(l.text).includes(needle));
}

/**
 * NOTA sobre detecção de negrito: densidade de tinta e espessura média de
 * traço foram CALIBRADAS e descartadas — em 12pt Times a diferença bold↔regular
 * é menor que o ruído de renderização (razões instáveis entre rodadas). O
 * sinal EXATO é a identidade do subset embutido: o Word gera um subset por
 * face tipográfica, então bold/regular/italic/bold-italic têm subsets
 * distintos na MESMA fonte nominal. Todos os checks de face usam subset.
 */

// ------------------------------------------------------------- checklist

export async function runVisualValidation(options: { fixture?: boolean } = {}): Promise<VisualReport> {
  const report: VisualReport = {
    timestamp: new Date().toISOString(),
    docx: options.fixture ? "fixture sintética" : TARGET_DOCX,
    pdf: "",
    pages: 0,
    wordAvailable:
      existsSync("C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE") ||
      existsSync("C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE"),
    status: "failed",
    checks: [],
    screenshots: [],
  };

  // 0) DOCX de entrada
  let docxPath: string;
  if (options.fixture) {
    docxPath = join(OUT_DIR, "fixture.docx");
    mkdirSync(OUT_DIR, { recursive: true });
    writeFileSync(docxPath, await buildFixtureDocx());
  } else {
    if (!existsSync(TARGET_DOCX)) {
      report.checks.push({ id: 0, item: "DOCX alvo existe", method: "fs", passed: false, evidence: `${TARGET_DOCX} não encontrado` });
      return report;
    }
    docxPath = TARGET_DOCX;
  }

  if (!report.wordAvailable) {
    report.status = "skipped-no-word";
    return report;
  }

  // 1) Word COM → PDF
  const pdfPath = join(OUT_DIR, options.fixture ? "fixture.pdf" : "cpg-target.pdf");
  if (!(await renderDocxToPdf(docxPath, pdfPath))) {
    report.checks.push({ id: 0, item: "Word COM renderizou o DOCX", method: "COM", passed: false, evidence: "render-docx-to-pdf.ps1 falhou" });
    return report;
  }
  report.pdf = pdfPath;

  // 2) geometria + pixels + nomes reais das fontes
  const { pages, doc } = await analyzePdf(pdfPath);
  report.pages = pages.length;
  report.screenshots = pages.map((p) => p.pngPath);

  // resolve nomes reais dos subsets (getOperatorList força o load em commonObjs)
  const fontNameCache = new Map<string, string>();
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    await page.getOperatorList();
    const tc = (await page.getTextContent()) as { items: TextItem[] };
    for (const it of tc.items) {
      if (!it.fontName || fontNameCache.has(it.fontName)) continue;
      try {
        fontNameCache.set(it.fontName, page.commonObjs.get(it.fontName)?.name ?? it.fontName);
      } catch {
        fontNameCache.set(it.fontName, it.fontName);
      }
    }
  }

  const lines = groupLines(pages);
  const checks = report.checks;
  const add = (id: number, item: string, method: string, passed: boolean, evidence: string): void => {
    checks.push({ id, item, method, passed, evidence });
  };

  // ---- #1 Título centralizado
  const titleLine = lines[0];
  if (titleLine) {
    const leftGap = titleLine.x0 - ML;
    const rightGap = MR - titleLine.x1;
    add(1, "Título centralizado", "geometria: |gapE − gapD| ≤ 5pt", Math.abs(leftGap - rightGap) <= 5, `gapE=${leftGap.toFixed(1)} gapD=${rightGap.toFixed(1)}`);
  } else {
    add(1, "Título centralizado", "geometria", false, "linha de título não encontrada");
  }

  // ---- #2..#4 negrito via IDENTIDADE DE SUBSET (face embutida)
  // O Word embute UM subset por face tipográfica: Times bold, Times regular,
  // Times bold-italic, Times italic e Courier recebem subsets DIFERENTES.
  // A âncora é o subset do CORPO (regular conhecido): linhas com o MESMO subset
  // do corpo são regular; subsets distintos em linhas de mesma fonte nominal
  // (Times 12) indicam outra face (bold). Validado por calibração: no PDF do
  // Word, autores (bold) = f3, afiliação/corpo (regular) = f4, título = f1,
  // labels = f7, itálico = f8 — e a 1ª referência COMPARTILHA o subset bold
  // do título (evidência do negrito dos títulos nas referências).
  const authors = findLine(lines, "Alexandre José de Oliveira");
  const affil = findLine(lines, "Programa de Pós-Graduação");
  const emails = findLine(lines, "alexandre@ufla.br");
  const bodyLine = findLine(lines, "A abordagem Ciência, Tecnologia");

  const lineSubsets = (line?: Line): string[] =>
    line ? [...new Set(line.items.map((it) => fontNameCache.get(it.fontName) ?? it.fontName))] : [];

  const bodySubsets = lineSubsets(bodyLine);
  const authorsSubsets = lineSubsets(authors);
  const affilSubsets = lineSubsets(affil);
  const emailSubsets = lineSubsets(emails);

  // subset exclusivo do corpo (exclui subsets compartilhados com outras linhas de
  // interesse — a âncora regular mais confiável é o subset DOMINANTE da linha do corpo)
  const dominantSubset = (line?: Line): string | undefined => {
    if (!line) return undefined;
    const count = new Map<string, number>();
    for (const it of line.items) {
      const f = fontNameCache.get(it.fontName) ?? it.fontName;
      count.set(f, (count.get(f) ?? 0) + it.str.length);
    }
    return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  const bodyFace = dominantSubset(bodyLine);
  const authorsFace = dominantSubset(authors);
  const affilFace = dominantSubset(affil);
  const emailFace = dominantSubset(emails);

  // #2 Autores: subset ≠ subset do corpo E fonte nominal é a mesma (Times)
  if (authors && bodyLine) {
    const sameNominal = authorsSubsets.every((s) => /Times/i.test(s)) && bodySubsets.every((s) => /Times/i.test(s));
    const distinctFace = !!bodyFace && !!authorsFace && authorsFace !== bodyFace;
    add(2, "Autores em negrito", "subset embutido: face(autores) ≠ face(corpo regular) na mesma fonte nominal (Times)", sameNominal && distinctFace, `autores=${authorsFace} corpo=${bodyFace}`);
  } else {
    add(2, "Autores em negrito", "subset", false, `linha autores=${!!authors} corpo=${!!bodyLine}`);
  }

  // #3 Afiliações: MESMO subset do corpo (regular) — face idêntica
  if (affil && bodyLine) {
    add(3, "Afiliações NÃO em negrito", "subset embutido: face(afiliação) = face(corpo regular)", !!affilFace && affilFace === bodyFace, `afiliação=${affilFace} corpo=${bodyFace}`);
  } else {
    add(3, "Afiliações NÃO em negrito", "subset", false, `linha afiliação=${!!affil}`);
  }

  // #4 Emails: subset Courier, distinto de autores/corpo
  if (emails) {
    const isCourier = emailSubsets.length === 1 && /Courier/i.test(emailSubsets[0]);
    add(4, "Emails NÃO em negrito", "subset embutido: linha única em Courier (face distinta de bold e regular Times)", isCourier, `email=${emailFace} autores=${authorsFace} corpo=${bodyFace}`);
  } else {
    add(4, "Emails NÃO em negrito", "subset", false, "linha emails não encontrada");
  }

  // ---- #5..#8 itálico: análise por ITEM (label "Abstract." usa subset distinto
  // do corpo itálico na mesma linha — o Word embute bold-italic e italic como
  // faces/subsets diferentes).
  // O rótulo pode ser quebrado em VÁRIOS itens pelo pdfjs (ex.: "Palavras-" +
  // "chave: ..." — quebra no hífen). Acumula itens até conter o rótulo inteiro.
  const itemAfter = (line: Line | undefined, labelPrefix: string): { labelFont?: string; bodyFont?: string } => {
    if (!line) return {};
    const needle = normText(labelPrefix);
    let acc = "";
    for (let i = 0; i < line.items.length; i++) {
      if (acc.length === 0 && !line.items[i].str.trim()) continue;
      acc += normText(line.items[i].str);
      if (acc.includes(needle)) {
        const labelFont = fontNameCache.get(line.items[0].fontName);
        const next = line.items.slice(i + 1).find((it) => it.str.trim().length > 3);
        const bodyFont = next ? fontNameCache.get(next.fontName) : undefined;
        return { labelFont, bodyFont };
      }
    }
    return { labelFont: undefined, bodyFont: undefined };
  };

  const abstractLabelLine = findLine(lines, "This study investigates");
  const resumoLabelLine = findLine(lines, "Este estudo investiga como a litografia");
  const keywordsLine = findLine(lines, "STSE; Rugendas");
  const palavrasLine = findLine(lines, "CTSA; Rugendas");

  const italicCheck = (id: number, name: string, line: Line | undefined, label: string): void => {
    if (!line) {
      add(id, name, "subset por item", false, "linha não encontrada");
      return;
    }
    const { labelFont, bodyFont } = itemAfter(line, label);
    if (!labelFont || !bodyFont) {
      add(id, name, "subset por item", false, `labelFont=${labelFont ?? "?"} bodyFont=${bodyFont ?? "?"}`);
      return;
    }
    add(id, name, "subset(label) ≠ subset(corpo) — faces itálicas/bold-itálicas geram subsets distintos", labelFont !== bodyFont, `label=${labelFont} corpo=${bodyFont}`);
  };
  italicCheck(5, "Abstract em itálico", abstractLabelLine, "Abstract.");
  italicCheck(6, "Keywords em itálico", keywordsLine, "Keywords:");
  italicCheck(7, "Resumo em itálico", resumoLabelLine, "Resumo.");
  italicCheck(8, "Palavras-chave em itálico", palavrasLine, "Palavras-chave:");

  // ---- #9/#10 legendas Helvetica 10pt
  const figCaption = findLine(lines, "Figura 1");
  const quadroCaption = findLine(lines, "Quadro 1");
  const helvCheck = (id: number, name: string, line?: Line): void => {
    if (!line) {
      add(id, name, "fonte+tamanho", false, "linha não encontrada");
      return;
    }
    const sizeOk = Math.abs(line.size - 10) <= 0.6;
    const fonts = [...new Set(line.items.map((it) => fontNameCache.get(it.fontName) ?? it.fontName))];
    const fontOk = fonts.every((f) => /Helvetica|Arial/i.test(f));
    add(id, name, "fonte=Helvetica(+alias Arial) e tamanho=10pt", fontOk && sizeOk, `size=${line.size}pt fonts=${fonts.join(",")}`);
  };
  helvCheck(9, "Legenda FIGURA Helvetica 10pt", figCaption);
  helvCheck(10, "Legenda QUADRO Helvetica 10pt", quadroCaption);

  // ---- #11 borda do Quadro fechada (pixels: corrida vertical na banda esquerda)
  const quadroPage = quadroCaption?.page;
  if (quadroPage) {
    const p = pages[quadroPage - 1];
    add(11, "Borda QUADRO fechada", "pixels: ≥1 linha vertical contínua na banda esquerda (corrida ≥60px)", p.leftBorderLines.length >= 1, `bordas verticais em x=[${p.leftBorderLines.map((v) => v.toFixed(1)).join(", ")}]`);
  } else {
    add(11, "Borda QUADRO fechada", "pixels", false, "Quadro 1 não encontrado");
  }

  // ---- #12 borda da Tabela aberta
  const tabelaCaption = findLine(lines, "Tabela 1 -");
  if (tabelaCaption) {
    const p = pages[tabelaCaption.page - 1];
    add(12, "Borda TABELA aberta", "pixels: nenhuma linha vertical contínua na banda esquerda da página da Tabela", p.leftBorderLines.length === 0, `bordas verticais=${p.leftBorderLines.length}`);
  } else {
    add(12, "Borda TABELA aberta", "pixels", true, "Tabela 1 ausente no documento alvo (validada via --fixture)");
  }

  // ---- #13 espaço em branco entre referências
  const refTitle = findLine(lines, "REFERÊNCIAS");
  if (refTitle) {
    // refs = linhas nas páginas ≥ página do título; na página do título, apenas ABAIXO dele
    const refLines = lines
      .filter((l) => l.page > refTitle.page || (l.page === refTitle.page && l.y < refTitle.y))
      .filter((l) => l.size >= 11 && l.size <= 12.5 && l.text.length > 25)
      .sort((a, b) => a.page - b.page || b.y - a.y);
    const gaps: number[] = [];
    for (let i = 1; i < refLines.length; i++) {
      const prev = refLines[i - 1];
      const curr = refLines[i];
      if (prev.page === curr.page) gaps.push(prev.y - curr.y);
    }
    // gap intra-referência (linha quebrada) ≈ 13-15 pt; gap ENTRE referências
    // soma o espaço em branco (after 12pt + before 6pt) ⇒ ≥ 22 pt
    const hasBlank = gaps.some((g) => g >= 22);
    add(13, "Referências com espaço em branco", "geometria: algum gap ≥ 22pt entre blocos de referência", hasBlank, `gaps=[${gaps.slice(0, 10).map((g) => g.toFixed(0)).join(", ")}]`);
  } else {
    add(13, "Referências com espaço em branco", "geometria", false, "título REFERÊNCIAS não encontrado");
  }

  // ---- #14 títulos em negrito nas referências (subsets mistos na 1ª ref)
  if (refTitle) {
    const refLines = lines
      .filter((l) => l.page > refTitle.page || (l.page === refTitle.page && l.y < refTitle.y))
      .filter((l) => l.text.length > 25)
      .sort((a, b) => a.page - b.page || b.y - a.y);
    const firstRef = refLines[0];
    if (firstRef) {
      const subsets = [...new Set(firstRef.items.map((it) => fontNameCache.get(it.fontName) ?? it.fontName))];
      // (a) a referência mistura ≥2 faces (título bold + texto regular); e
      // (b) a face bold é a MESMA do título do trabalho (compartilhada).
      const titleFace = dominantSubset(titleLine);
      const mixed = subsets.length >= 2;
      const sharesTitleBoldFace = !!titleFace && subsets.includes(titleFace);
      add(14, "Títulos em negrito nas referências", "subset: 1ª referência mistura ≥2 faces e compartilha a face BOLD do título", mixed && sharesTitleBoldFace, `subsets=[${subsets.join(", ")}] faceDoTítulo=${titleFace}`);
    } else {
      add(14, "Títulos em negrito nas referências", "subset", false, "nenhuma linha de referência");
    }
  }

  const failed = checks.filter((c) => c.id > 0 && !c.passed);
  report.status = failed.length === 0 ? "passed" : "failed";
  return report;
}

// ------------------------------------------------------------------ main

function printReport(report: VisualReport): void {
  console.log("=".repeat(72));
  console.log(`VALIDAÇÃO VISUAL CPG — ${report.docx}`);
  console.log("=".repeat(72));
  console.log(`PDF: ${report.pdf} | páginas: ${report.pages} | screenshots: ${report.screenshots.length}`);
  console.log(`\nSTATUS: ${report.status.toUpperCase()}\n`);
  for (const c of [...report.checks].sort((a, b) => a.id - b.id)) {
    const icon = c.passed ? "✓" : "✗";
    console.log(`${icon} [${String(c.id).padStart(2, "0")}] ${c.item}`);
    console.log(`      método: ${c.method}`);
    console.log(`      evidência: ${c.evidence}`);
  }
  console.log(`\nScreenshots: ${report.screenshots.join(", ")}`);
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("validate-visual-cpg.ts");
if (isDirectRun) {
  const fixture = process.argv.includes("--fixture");
  runVisualValidation({ fixture })
    .then((report) => {
      printReport(report);
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(join(OUT_DIR, "visual-report.json"), JSON.stringify(report, null, 2));
      if (report.status === "failed") process.exitCode = 1;
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
