/**
 * MÉTRICAS DE COMPARAÇÃO VISUAL REAL — SSIM + pHash + imagem de diff.
 *
 * Compara rasterizações (RGB) de duas páginas A4 renderizadas pelo MESMO Word.
 * Suporta deslocamento vertical (quebra de página): a comparação principal é
 * feita melhor-alinhada verticalmente (procura o alinhamento com maior SSIM);
 * a imagem de diff é gerada no melhor alinhamento.
 *
 * Saída: nota por página (0..1), classificação PASS/WARN/FAIL, evidência de
 * regiões divergentes e PNG de diff (pixelmatch) + grade de células divergentes.
 */
import { ImageSSIM } from "./vendor/image-ssim.js";
import pixelmatchPkg from "pixelmatch";

const pixelmatchCjs: typeof pixelmatchPkg =
  (pixelmatchPkg as unknown as { default?: typeof pixelmatchPkg }).default ?? pixelmatchPkg;

export interface RgbaImage {
  /** RGBA ou RGB, row-major (channels define). */
  data: Uint8ClampedArray;
  width: number;
  height: number;
  channels: 3 | 4;
}

export interface PageComparison {
  ssimBest: number;
  ssimAtZero: number;
  /** Alinhamento vertical (passo de 4 px) com melhor SSIM; negativo = template acima. */
  bestOffsetRows: number;
  phashTemplate: string;
  phashGenerated: string;
  phashHamming: number;
  /** Gate: > 0.95 PASS, 0.85–0.95 WARN, < 0.85 FAIL. */
  gate: "PASS" | "WARN" | "FAIL";
  /** Fração de pixels divergentes (pixelmatch, threshold 0.1) no melhor alinhamento. */
  diffPixelRatio: number;
  /** Linhas (de 4 px) com concentração de diferença — evidência de regiões. */
  hotRows: Array<{ row: number; ratio: number }>;
  diffPng?: Uint8Array;
}

interface ImageDataLike {
  data: Uint8ClampedArray | Uint8Array;
  width: number;
  height: number;
}

/** Converte canvas ImageData (RGBA) para RGB (3 canais, formato do image-ssim). */
export function imageDataToRgb(img: ImageDataLike): RgbaImage {
  const out = new Uint8ClampedArray(img.width * img.height * 3);
  for (let i = 0, j = 0; i < img.width * img.height; i++, j += 3) {
    out[j] = img.data[i * 4];
    out[j + 1] = img.data[i * 4 + 1];
    out[j + 2] = img.data[i * 4 + 2];
  }
  return { data: out, width: img.width, height: img.height, channels: 3 };
}

function ssimOf(a: RgbaImage, b: RgbaImage): number {
  try {
    return ImageSSIM.compare(a as never, b as never, 8).ssim;
  } catch {
    return 0;
  }
}

/**
 * SSIM deslocado: recorta a sobreposição das imagens dado um deslocamento
 * vertical em PIXELS (offsetPx pode ser negativo) e compara os recortes.
 */
function ssimAtOffset(tpl: RgbaImage, gen: RgbaImage, offsetPx: number): number {
  const y0 = Math.max(0, offsetPx);
  const y1 = Math.min(tpl.height, gen.height + offsetPx);
  if (y1 - y0 < 64) return 0;
  const h = y1 - y0;
  const w = Math.min(tpl.width, gen.width);
  const subTpl = { data: tpl.data.subarray(y0 * w * 3, y1 * w * 3), width: w, height: h, channels: 3 as const };
  const subGenY = y0 - offsetPx;
  const subGen = { data: gen.data.subarray(subGenY * w * 3, (subGenY + h) * w * 3), width: w, height: h, channels: 3 as const };
  return ssimOf(subTpl, subGen);
}

/** pHash 64-bit (DCT 32×32 → 8×8 de baixa frequência → bits vs mediana). */
export function perceptualHash(img: ImageDataLike): string {
  const N = 32;
  const stepX = img.width / N;
  const stepY = img.height / N;
  const gray = new Float64Array(N * N);
  for (let by = 0; by < N; by++) {
    for (let bx = 0; bx < N; bx++) {
      let sum = 0;
      let count = 0;
      const x0 = Math.floor(bx * stepX);
      const y0 = Math.floor(by * stepY);
      const x1 = Math.min(img.width, Math.floor((bx + 1) * stepX));
      const y1 = Math.min(img.height, Math.floor((by + 1) * stepY));
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * img.width + x) * 4;
          sum += 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
          count++;
        }
      }
      gray[by * N + bx] = count ? sum / count : 255;
    }
  }
  const dct = new Float64Array(64);
  for (let u = 0; u < 8; u++) {
    const cu = u === 0 ? Math.SQRT1_2 : 1;
    for (let v = 0; v < 8; v++) {
      const cv = v === 0 ? Math.SQRT1_2 : 1;
      let sum = 0;
      for (let x = 0; x < N; x++) {
        for (let y = 0; y < N; y++) {
          sum += gray[y * N + x] * Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N)) * Math.cos(((2 * y + 1) * v * Math.PI) / (2 * N));
        }
      }
      dct[u * 8 + v] = 0.25 * cu * cv * sum;
    }
  }
  const vals = Array.from(dct).sort((a, b) => a - b);
  const median = (vals[31] + vals[32]) / 2;
  let bits = "";
  for (let i = 0; i < 64; i++) bits += dct[i] > median ? "1" : "0";
  return bits;
}

/**
 * SSIM ESTRUTURAL de layout: mapa de densidade de tinta por célula (8 pt),
 * robusto à escolha das palavras. Duas páginas com a MESMA estrutura (grade de
 * linhas, margens, posição de blocos) mas textos diferentes pontuam alto aqui,
 * enquanto o SSIM de pixels cru penaliza qualquer diferença de texto.
 */
export function inkCellMap(img: ImageDataLike, cellPx: number): RgbaImage {
  const cols = Math.floor(img.width / cellPx);
  const rows = Math.floor(img.height / cellPx);
  const out = new Uint8ClampedArray(cols * rows * 3);
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let ink = 0;
      const x0 = cx * cellPx;
      const y0 = cy * cellPx;
      for (let y = y0; y < y0 + cellPx; y++) {
        for (let x = x0; x < x0 + cellPx; x++) {
          const i = (y * img.width + x) * 4;
          const lum = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
          if (lum < 200) ink++;
        }
      }
      // fração de tinta na célula, contrastada (linha de texto ≈ 0.4-0.8)
      const v = Math.min(255, Math.round((ink / (cellPx * cellPx)) * 420));
      const j = (cy * cols + cx) * 3;
      out[j] = v;
      out[j + 1] = v;
      out[j + 2] = v;
    }
  }
  return { data: out, width: cols, height: rows, channels: 3 };
}

/** SSIM estrutural com busca de alinhamento vertical (células de layout). */
export function compareLayoutStructural(tpl: ImageDataLike, gen: ImageDataLike, options: { cellPx?: number; alignmentRangeCells?: number } = {}): { ssimLayout: number; bestOffsetCells: number } {
  const cellPx = options.cellPx ?? 16; // 16 px @2x = 8 pt
  const range = options.alignmentRangeCells ?? 6;
  const mapT = inkCellMap(tpl, cellPx);
  const mapG = inkCellMap(gen, cellPx);
  let best = -1;
  let bestOff = 0;
  for (let off = -range; off <= range; off++) {
    const s = ssimAtOffset(mapT, mapG, off);
    if (s > best) {
      best = s;
      bestOff = off;
    }
  }
  return { ssimLayout: round4(best), bestOffsetCells: bestOff };
}

/** Perfil de tinta por linha de pixels (0..1) — grade de linhas do documento. */
export function rowInkProfile(img: ImageDataLike): Float64Array {
  const out = new Float64Array(img.height);
  for (let y = 0; y < img.height; y++) {
    let ink = 0;
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const lum = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
      if (lum < 200) ink++;
    }
    out[y] = ink / img.width;
  }
  return out;
}

/** Correlação de Pearson entre perfis com melhor deslocamento vertical. */
export function rowProfileCorrelation(a: Float64Array, b: Float64Array, maxShiftPx = 32): { r: number; shiftPx: number } {
  let best = { r: -1, shiftPx: 0 };
  for (let s = -maxShiftPx; s <= maxShiftPx; s += 2) {
    const y0 = Math.max(0, s);
    const y1 = Math.min(a.length, b.length + s);
    let n = 0;
    let sa = 0;
    let sb = 0;
    for (let y = y0; y < y1; y++) {
      const va = a[y];
      const vb = b[y - s];
      sa += va;
      sb += vb;
      n++;
    }
    const ma = sa / n;
    const mb = sb / n;
    let num = 0;
    let da = 0;
    let db = 0;
    for (let y = y0; y < y1; y++) {
      const va = a[y] - ma;
      const vb = b[y - s] - mb;
      num += va * vb;
      da += va * va;
      db += vb * vb;
    }
    const r = da > 0 && db > 0 ? num / Math.sqrt(da * db) : 0;
    if (r > best.r) best = { r, shiftPx: s };
  }
  return { r: round4(best.r), shiftPx: best.shiftPx };
}

export function hammingBits(a: string, b: string): number {
  if (a.length !== b.length) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++;
  return d;
}

/**
 * Compara uma página do template com a página correspondente do gerado.
 * Procura o melhor alinhamento vertical em {-64..+64} px (passo 4 px ≈ 0.75 pt).
 * Espera entradas RGBA (canvas getImageData).
 */
export function comparePages(
  tpl: ImageDataLike,
  gen: ImageDataLike,
  options: { renderDiffPng?: boolean; alignmentRangePx?: number } = {},
): PageComparison {
  const tplRgb = imageDataToRgb(tpl);
  const genRgb = imageDataToRgb(gen);
  const range = options.alignmentRangePx ?? 64;
  const step = 4;

  let best = { offsetPx: 0, ssim: -1 };
  let ssimZero = 0;
  for (let off = -range; off <= range; off += step) {
    const s = ssimAtOffset(tplRgb, genRgb, off);
    if (off === 0) ssimZero = s;
    if (s > best.ssim) best = { offsetPx: off, ssim: s };
  }
  const bestOffsetRows = best.offsetPx / step;

  // Recortes alinhados (RGBA) para diff/phash
  const w = Math.min(tpl.width, gen.width);
  const yA0 = Math.max(0, best.offsetPx);
  const yB0 = Math.max(0, -best.offsetPx);
  const h = Math.min(tpl.height - yA0, gen.height - yB0);
  const a = rgbaCrop(tpl, yA0, w, h);
  const b = rgbaCrop(gen, yB0, w, h);

  const diffRgba = new Uint8ClampedArray(w * h * 4);
  const diffCount = pixelmatchCjs(a.data as never, b.data as never, diffRgba as never, w, h, { threshold: 0.1 });
  const diffRatio = diffCount / (w * h);

  const { hotRows } = hotRowsOf(diffRgba, w, h);

  const phT = perceptualHash(a);
  const phG = perceptualHash(b);

  const gate: PageComparison["gate"] = best.ssim > 0.95 ? "PASS" : best.ssim >= 0.85 ? "WARN" : "FAIL";
  return {
    ssimBest: round4(best.ssim),
    ssimAtZero: round4(ssimZero),
    bestOffsetRows,
    phashTemplate: phT,
    phashGenerated: phG,
    phashHamming: hammingBits(phT, phG),
    gate,
    diffPixelRatio: round4(diffRatio),
    hotRows,
    diffPng: undefined,
  };
}

/** Gera PNG de diff (vermelho = divergente) a partir do diffRgba do pixelmatch. */
export function encodeDiffPng(diffRgba: Uint8ClampedArray, w: number, h: number, encode: (d: Uint8ClampedArray, w: number, hh: number) => Promise<Uint8Array>): Promise<Uint8Array> {
  return encode(diffRgba, w, h);
}

function rgbaCrop(img: ImageDataLike, y0: number, w: number, h: number): { data: Uint8ClampedArray; width: number; height: number } {
  const out = new Uint8ClampedArray(w * h * 4);
  const sw = img.width;
  for (let y = 0; y < h; y++) {
    const srcRow = (y0 + y) * sw;
    for (let x = 0; x < w; x++) {
      const si = (srcRow + x) * 4;
      const di = (y * w + x) * 4;
      out[di] = img.data[si];
      out[di + 1] = img.data[si + 1];
      out[di + 2] = img.data[si + 2];
      out[di + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

/** Linhas de 4 px com > 12% de pixels divergentes (pixelmatch pinta em vermelho). */
function hotRowsOf(diffRgba: Uint8ClampedArray, w: number, h: number): { hotRows: Array<{ row: number; ratio: number }> } {
  const ROW = 4;
  const hotRows: Array<{ row: number; ratio: number }> = [];
  for (let ry = 0; ry < h; ry += ROW) {
    let d = 0;
    const rows = Math.min(ROW, h - ry);
    for (let y = ry; y < ry + rows; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (diffRgba[i] > 200 && diffRgba[i + 1] < 60 && diffRgba[i + 2] < 60) d++;
      }
    }
    const ratio = d / (rows * w);
    if (ratio > 0.12) hotRows.push({ row: ry, ratio: round4(ratio) });
  }
  hotRows.sort((x, y) => y.ratio - x.ratio);
  return { hotRows: hotRows.slice(0, 20) };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}
