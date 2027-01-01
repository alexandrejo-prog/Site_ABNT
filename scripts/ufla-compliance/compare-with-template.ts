/**
 * COMPARAÇÃO VISUAL REAL — template oficial CPG vs DOCX gerado.
 *
 * Pipeline (Prompt 1):
 *   1. Renderiza `docs/Templates_CPG/TemplateResumo_Expandido.*.doc` no Word → PDF;
 *   2. Renderiza o DOCX gerado/alvo no Word → PDF;
 *   3. Rasteriza cada página dos dois PDFs em PNG (pdfjs + node-canvas);
 *   4. Compara página a página com SSIM (janela 8) + pHash (DCT 64-bit);
 *   5. Gera imagem de DIFF (pixelmatch) e lista regiões divergentes;
 *   6. GATE: SSIM > 0.95 PASS · 0.85–0.95 WARN · < 0.85 FAIL.
 *
 * Saída em artifacts/visual/{template,generated,diff}/page-N.png + report.json.
 *
 * Uso:
 *   npx tsx scripts/ufla-compliance/compare-with-template.ts            # alvo em disco
 *   npx tsx scripts/ufla-compliance/compare-with-template.ts --fixture  # fixture sintética
 *
 * Sem Word: status skipped-no-word, exit 0 (convenção dos gates físicos).
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// (pathToFileURL importado acima)
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
// `TextItem` não é exportado pelos tipos do mjs do pdfjs-dist — interface local
// mínima (str + transform) igual a validate-visual-cpg.ts.
interface TextItem {
  str: string;
  transform: number[];
}
// Rasterização com node-canvas (`canvas`): é o backend esperado pelo
// NodeCanvasFactory do pdfjs-dist (importa "canvas" internamente). Usar
// @napi-rs/canvas no MESMO processo que o pdfjs crashava com access violation
// (0xC0000005) por conflito entre as duas bibliotecas nativas.
import { createCanvas } from "canvas";
import { comparePages, perceptualHash, hammingBits, compareLayoutStructural, rowInkProfile, rowProfileCorrelation } from "./visual-diff-metrics.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..", "..");
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(join(ROOT, "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.mjs")).href;

const RENDER_PS1 = join(__dirname, "render-docx-to-pdf.ps1");
const TARGET_DOCX = resolve(ROOT, "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx");
const TEMPLATE_DOC = resolve(ROOT, "docs", "Templates_CPG", "TemplateResumo_Expandido.aa3a941398f94471bd94.doc");
const OUT = join(ROOT, "artifacts", "visual");

const SCALE = 2; // rasterização: 2 px/pt

interface PageComparisonReport {
  page: number;
  /** SSIM de pixels bruto (diagnóstico — sensível a diferenças de texto). */
  ssimBest: number;
  ssimAtZero: number;
  bestOffsetRows: number;
  /** SSIM ESTRUTURAL de layout (células de tinta 8 pt) — base do GATE. */
  ssimLayout: number;
  layoutOffsetCells: number;
  /** Correlação do perfil de tinta por linha (corroboração estrutural). */
  rowCorrelation: number;
  phashHamming: number;
  gate: "PASS" | "WARN" | "FAIL";
  diffPixelRatio: number;
  hotRegions: string[];
  files: { template: string; generated: string; diff: string };
}

export interface TemplateVisualReport {
  timestamp: string;
  template: string;
  generated: string;
  pagesCompared: number;
  wordAvailable: boolean;
  status: "passed" | "warning" | "failed" | "skipped-no-word";
  mode?: string;
  meanSsim: number;
  meanLayoutSsim: number;
  meanRowCorrelation: number;
  /** Métrica do gate: SSIM estrutural de layout (robusto a diferenças de texto). */
  gateMetric: string;
  pageGateThresholds: { pass: number; warn: number };
  pages: PageComparisonReport[];
  reportPath: string;
}

function wordAvailable(): boolean {
  return (
    existsSync("C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE") ||
    existsSync("C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE")
  );
}

function renderToPdf(docxPath: string, pdfPath: string): boolean {
  const res = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", RENDER_PS1, "-DocxPath", resolve(docxPath), "-PdfPath", resolve(pdfPath)],
    { encoding: "utf8", timeout: 240_000 },
  );
  return res.status === 0 && existsSync(pdfPath);
}

class NapiCanvasFactory {
  create(width: number, height: number): { canvas: unknown; context: CanvasRenderingContext2D } {
    const canvas = createCanvas(width, height);
    return { canvas, context: canvas.getContext("2d") as unknown as CanvasRenderingContext2D };
  }
  reset(cc: { canvas: unknown; context: CanvasRenderingContext2D }, width: number, height: number): void {
    const canvas = createCanvas(width, height);
    cc.canvas = canvas;
    cc.context = canvas.getContext("2d") as unknown as CanvasRenderingContext2D;
  }
  destroy(cc: { canvas: unknown; context: CanvasRenderingContext2D }): void {
    cc.canvas = null;
    cc.context = null as unknown as CanvasRenderingContext2D;
  }
}

/** Rasteriza todas as páginas de um PDF em PNG + ImageData. */
async function rasterizePdf(pdfPath: string, outDir: string, prefix: string): Promise<Array<{ page: number; pngPath: string; imageData: ImageDataLikeT }>> {
  mkdirSync(outDir, { recursive: true });
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(readFileSync(pdfPath)),
    canvasFactory: new NapiCanvasFactory(),
  } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  const out: Array<{ page: number; pngPath: string; imageData: ImageDataLikeT }> = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: SCALE });
    const canvas = createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx as unknown as CanvasRenderingContext2D, viewport: vp }).promise;
    const pngPath = join(outDir, `${prefix}-page-${p}.png`);
    writeFileSync(pngPath, canvas.toBuffer("image/png"));
    out.push({ page: p, pngPath, imageData: ctx.getImageData(0, 0, canvas.width, canvas.height) as unknown as ImageDataLikeT });
  }
  return out;
}

interface ImageDataLikeT {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/**
 * ROUND-TRIP mesmo-conteúdo: extrai os campos DO PRÓPRIO PDF do template
 * (título 16pt, autores, afiliações, emails 10pt, Abstract, Keywords, Resumo,
 * Palavras-chave e as seções do corpo) e gera um DOCX com o NOSSO exportador
 * CPG usando exatamente esse texto. Comparar esse render com o render do
 * template é um teste visual com o MESMO conteúdo — divergência de layout =
 * diferença REAL de formatação no exportador.
 *
 * (A via import→export não serve: o pipeline do app é um GERADOR — reconstrói
 * o documento no modelo de campos e duplica conteúdo do template.)
 */
interface TemplateFields {
  title: string;
  authors: string;
  affiliations: string;
  emails: string;
  abstractText: string;
  keywords: string;
  resumo: string;
  palavrasChave: string;
  bodyLines: Array<{ heading: boolean; text: string }>;
}

async function extractTemplateFieldsFromPdf(pdfPath: string): Promise<TemplateFields> {
  const doc = await pdfjsLib.getDocument({
    data: new Uint8Array(readFileSync(pdfPath)),
    canvasFactory: new NapiCanvasFactory(),
  } as Parameters<typeof pdfjsLib.getDocument>[0]).promise;
  const page = await doc.getPage(1);
  const tc = (await page.getTextContent()) as { items: TextItem[] };
  const byY = new Map<number, TextItem[]>();
  for (const it of tc.items) {
    if (!it.str?.trim()) continue;
    const y = Math.round(it.transform[5]);
    const key = [...byY.keys()].find((k) => Math.abs(k - y) <= 1.5) ?? y;
    if (!byY.has(key)) byY.set(key, []);
    byY.get(key)!.push(it);
  }
  const lines = [...byY.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([y, items]) => {
      items.sort((a, b) => a.transform[4] - b.transform[4]);
      const sizes = items.map((i) => Math.hypot(i.transform[0], i.transform[1])).sort((a, b) => a - b);
      return {
        y,
        size: sizes[Math.floor(sizes.length / 2)],
        text: items.map((i) => i.str).join(" ").replace(/\s+/g, " ").trim(),
      };
    })
    .filter((l) => l.text.length > 0);

  const f: TemplateFields = { title: "", authors: "", affiliations: "", emails: "", abstractText: "", keywords: "", resumo: "", palavrasChave: "", bodyLines: [] };
  let section: "head" | "abstract" | "keywords" | "resumo" | "palavras" | "body" = "head";
  for (const l of lines) {
    const t = l.text;
    if (section === "head") {
      if (l.size >= 15) {
        f.title = (f.title ? f.title + " " : "") + t;
        continue;
      }
      if (/^Autor\s*1/.test(t) || /^Autor es/.test(t)) {
        f.authors = t;
        continue;
      }
      if (/^\d+$/.test(t)) continue; // marcador superscript isolado
      if (/Departamento|Faculdade|Instituto|Caixa Postal|\(UFLA\)/i.test(t)) {
        f.affiliations = (f.affiliations ? f.affiliations + "\n" : "") + t.replace(/^\d+\s*/, "");
        continue;
      }
      if (/@/.test(t) && l.size <= 10.5) {
        f.emails = t;
        continue;
      }
      if (/^Abstract\./.test(t)) {
        section = "abstract";
        f.abstractText = t.replace(/^Abstract\./, "").trim();
        continue;
      }
      continue;
    }
    if (section === "abstract") {
      if (/^Keywords\s*:/i.test(t)) {
        section = "keywords";
        f.keywords = t.replace(/^Keywords\s*:/i, "").trim();
      } else {
        f.abstractText += " " + t;
      }
      continue;
    }
    if (section === "keywords") {
      if (/^Resumo\./.test(t)) {
        section = "resumo";
        f.resumo = t.replace(/^Resumo\./, "").trim();
      }
      continue;
    }
    if (section === "resumo") {
      if (/^Palavras-chave\s*:/i.test(t)) {
        section = "palavras";
        f.palavrasChave = t.replace(/^Palavras-chave\s*:/i, "").trim();
      } else {
        f.resumo += " " + t;
      }
      continue;
    }
    if (section === "palavras") {
      if (l.size >= 12.5 && /^\d+\s*\./.test(t)) {
        section = "body";
        f.bodyLines.push({ heading: true, text: t });
      }
      continue;
    }
    // body
    if (l.size >= 12.5 && (/^\d+\s*\./.test(t) || /^\d+\.\d+/.test(t))) {
      f.bodyLines.push({ heading: true, text: t });
    } else {
      f.bodyLines.push({ heading: false, text: t });
    }
  }
  return f;
}

async function buildRoundtripDocx(): Promise<string> {
  const tmpDir = join(ROOT, "tmp", "visual");
  mkdirSync(tmpDir, { recursive: true });
  const fields = await extractTemplateFieldsFromPdf(join(OUT, "template.pdf"));
  const { generateCpgDocxBlob } = await import(pathToFileURL(join(ROOT, "src", "export-cpg-docx.ts")).href);
  const { emptyAcademicFields } = await import(pathToFileURL(join(ROOT, "src", "ufla-rules.ts")).href);
  // editorText: seções do corpo (headings '# ' mapeiam para Título 1 no exportador)
  const editorText = fields.bodyLines
    .map((l) => (l.heading ? "# " + l.text : l.text))
    .join("\n\n");
  const blob = await generateCpgDocxBlob({
    fields: {
      ...emptyAcademicFields(),
      workType: "resumo_expandido_cpg",
      title: fields.title,
      author: fields.authors.replace(/,\s*/g, "; "),
      program: fields.affiliations,
      course: fields.emails,
      abstractText: fields.abstractText,
      keywords: fields.keywords,
      resumo: fields.resumo,
      palavrasChave: fields.palavrasChave,
      referencias: "",
    },
    editorText,
    importedImages: [],
    importedTables: [],
  });
  const outPath = join(tmpDir, "roundtrip.docx");
  writeFileSync(outPath, Buffer.from(await blob.arrayBuffer()));
  return outPath;
}

/** Gera PNG de diff com fundo branco e divergências em vermelho. */
async function writeDiffPng(diffRgba: Uint8ClampedArray, w: number, h: number, outPath: string): Promise<void> {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext("2d");
  // Branco onde idêntico (alpha 0 no diff do pixelmatch), vermelho onde divergente
  const img = ctx.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const isDiff = diffRgba[i * 4] > 200 && diffRgba[i * 4 + 1] < 60 && diffRgba[i * 4 + 2] < 60;
    img.data[i * 4] = isDiff ? 220 : 255;
    img.data[i * 4 + 1] = isDiff ? 30 : 255;
    img.data[i * 4 + 2] = isDiff ? 30 : 255;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  writeFileSync(outPath, canvas.toBuffer("image/png"));
}

export async function runTemplateComparison(options: { fixture?: boolean; roundtrip?: boolean } = {}): Promise<TemplateVisualReport> {
  const report: TemplateVisualReport = {
    timestamp: new Date().toISOString(),
    template: TEMPLATE_DOC,
    generated: options.fixture ? "fixture sintética (tmp/visual/fixture.docx)" : TARGET_DOCX,
    pagesCompared: 0,
    wordAvailable: wordAvailable(),
    status: "failed",
    meanSsim: 0,
    meanLayoutSsim: 0,
    meanRowCorrelation: 0,
    gateMetric: "ssimLayout (SSIM de células de tinta 8pt, melhor alinhamento vertical)",
    pageGateThresholds: { pass: 0.95, warn: 0.85 },
    pages: [],
    reportPath: join(OUT, "report.json"),
  };
  if (!report.wordAvailable) {
    report.status = "skipped-no-word";
    return report;
  }
  if (!existsSync(TEMPLATE_DOC)) {
    report.status = "failed";
    return report;
  }

  const dirT = join(OUT, "template");
  const dirG = join(OUT, "generated");
  const dirD = join(OUT, "diff");
  mkdirSync(dirT, { recursive: true });
  mkdirSync(dirG, { recursive: true });
  mkdirSync(dirD, { recursive: true });

  // 1) Template → PDF → PNG
  const pdfT = join(OUT, "template.pdf");
  if (!renderToPdf(TEMPLATE_DOC, pdfT)) return { ...report, status: "failed" };
  const pagesT = await rasterizePdf(pdfT, dirT, "template");

  // 2) Gerado → PDF → PNG
  let generatedPath: string;
  let mode = options.fixture ? "fixture" : options.roundtrip ? "roundtrip" : "target";
  if (options.fixture) {
    const { buildFixtureDocx } = await import("./validate-visual-cpg.js");
    generatedPath = join(ROOT, "tmp", "visual", "fixture.docx");
    mkdirSync(join(ROOT, "tmp", "visual"), { recursive: true });
    writeFileSync(generatedPath, await buildFixtureDocx());
  } else if (options.roundtrip) {
    generatedPath = await buildRoundtripDocx();
    mode = "roundtrip";
  } else {
    generatedPath = TARGET_DOCX;
  }
  if (!existsSync(generatedPath)) return { ...report, status: "failed" };
  report.mode = mode;
  report.generated = `${mode}: ${generatedPath}`;
  const pdfG = join(OUT, "generated.pdf");
  if (!renderToPdf(generatedPath, pdfG)) return { ...report, status: "failed" };
  const pagesG = await rasterizePdf(pdfG, dirG, "generated");

  // 3) Comparação página a página (best-alignment SSIM)
  const n = Math.min(pagesT.length, pagesG.length);
  for (let i = 0; i < n; i++) {
    const cmp = comparePages(pagesT[i].imageData, pagesG[i].imageData);
    const layout = compareLayoutStructural(pagesT[i].imageData, pagesG[i].imageData);
    const rowT = rowInkProfile(pagesT[i].imageData);
    const rowG = rowInkProfile(pagesG[i].imageData);
    const rowCorr = rowProfileCorrelation(rowT, rowG);
    // GATE pela métrica ESTRUTURAL (texto difere por natureza entre template e
    // trabalho real; pixel-SSIM puro não é gate válido — fica como diagnóstico).
    const gate: PageComparisonReport["gate"] = layout.ssimLayout > 0.95 ? "PASS" : layout.ssimLayout >= 0.85 ? "WARN" : "FAIL";
    const diffPath = join(dirD, `diff-page-${i + 1}.png`);
    await writeDiffPng(await diffRgbaOf(pagesT[i].imageData, pagesG[i].imageData), Math.min(pagesT[i].imageData.width, pagesG[i].imageData.width), Math.min(pagesT[i].imageData.height, pagesG[i].imageData.height), diffPath);
    report.pages.push({
      page: i + 1,
      ssimBest: cmp.ssimBest,
      ssimAtZero: cmp.ssimAtZero,
      bestOffsetRows: cmp.bestOffsetRows,
      ssimLayout: layout.ssimLayout,
      layoutOffsetCells: layout.bestOffsetCells,
      rowCorrelation: rowCorr.r,
      phashHamming: cmp.phashHamming,
      gate,
      diffPixelRatio: cmp.diffPixelRatio,
      hotRegions: cmp.hotRows.slice(0, 5).map((r) => `y≈${r.row}·${(r.ratio * 100).toFixed(1)}% divergente`),
      files: {
        template: pagesT[i].pngPath,
        generated: pagesG[i].pngPath,
        diff: diffPath,
      },
    });
  }
  report.pagesCompared = n;
  report.meanSsim = n ? round4(report.pages.reduce((s, p) => s + p.ssimBest, 0) / n) : 0;
  report.meanLayoutSsim = n ? round4(report.pages.reduce((s, p) => s + p.ssimLayout, 0) / n) : 0;
  report.meanRowCorrelation = n ? round4(report.pages.reduce((s, p) => s + p.rowCorrelation, 0) / n) : 0;
  report.status = n === 0 ? "failed" : report.pages.some((p) => p.gate === "FAIL") ? "failed" : report.pages.some((p) => p.gate === "WARN") ? "warning" : "passed";
  return report;
}

/** Recalcula o diff RGBA (para o PNG) — o comparePages não o devolve por padrão. */
async function diffRgbaOf(tpl: ImageDataLikeT, gen: ImageDataLikeT): Promise<Uint8ClampedArray> {
  const pixelmatchPkg = (await import("pixelmatch")).default;
  const w = Math.min(tpl.width, gen.width);
  const h = Math.min(tpl.height, gen.height);
  const out = new Uint8ClampedArray(w * h * 4);
  pixelmatchPkg(
    cropRgba(tpl, w, h) as never,
    cropRgba(gen, w, h) as never,
    out as never,
    w,
    h,
    { threshold: 0.1 },
  );
  return out;
}

function cropRgba(img: ImageDataLikeT, w: number, h: number): Uint8ClampedArray {
  if (img.width === w && img.height === h) return img.data as Uint8ClampedArray;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * img.width + x) * 4;
      const di = (y * w + x) * 4;
      out[di] = img.data[si];
      out[di + 1] = img.data[si + 1];
      out[di + 2] = img.data[si + 2];
      out[di + 3] = img.data[si + 3];
    }
  }
  return out;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// ------------------------------------------------------------------ main

function printReport(r: TemplateVisualReport): void {
  console.log("=".repeat(72));
  console.log("VALIDAÇÃO VISUAL — SSIM COMPARISON (template oficial vs gerado)");
  console.log("=".repeat(72));
  console.log(`📄 Template:  ${r.template}`);
  console.log(`📄 Generated: ${r.generated}`);
  if (r.status === "skipped-no-word") {
    console.log("\nSTATUS: SKIPPED-NO-WORD (Word indisponível nesta máquina)");
    return;
  }
  for (const p of r.pages) {
    const icon = p.gate === "PASS" ? "✅" : p.gate === "WARN" ? "⚠️ " : "❌";
    console.log(`\n## PÁGINA ${p.page}`);
    console.log(`- SSIM layout (gate): ${p.ssimLayout} · correlação de linhas: ${p.rowCorrelation}`);
    console.log(`- SSIM pixels (diagnóstico): ${p.ssimBest} · diff pixels: ${(p.diffPixelRatio * 100).toFixed(2)}% · pHash: ${p.phashHamming}/64`);
    console.log(`- Status: ${icon} ${p.gate}`);
    if (p.hotRegions.length) console.log(`- Diferenças: ${p.hotRegions.join(" · ")}`);
  }
  const icon = r.status === "passed" ? "✅" : r.status === "warning" ? "⚠️ " : "❌";
  console.log(`\n## GERAL\n- Média SSIM layout: ${r.meanLayoutSsim} · pixels: ${r.meanSsim} · correlação: ${r.meanRowCorrelation}\n- Status: ${icon} ${r.status.toUpperCase()}`);
  console.log(`\nReport: ${r.reportPath}`);
}

const isDirectRun = process.argv[1]?.replace(/\\/g, "/").endsWith("compare-with-template.ts");
if (isDirectRun) {
  const fixture = process.argv.includes("--fixture");
  const roundtrip = process.argv.includes("--roundtrip");
  runTemplateComparison({ fixture, roundtrip })
    .then((r) => {
      mkdirSync(OUT, { recursive: true });
      writeFileSync(r.reportPath, JSON.stringify(r, null, 2));
      printReport(r);
      if (r.status === "failed") process.exitCode = 1;
    })
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
