/**
 * TRAVA ANTI-REGRESSÃO — Quadro/Tabela no exportador CPG (Manual UFLA §3.2.10).
 *
 * Bordas por rótulo da legenda:
 *   - Quadro N  → bordas FECHADAS em todos os lados (top/left/bottom/right/
 *     insideH/insideV = single);
 *   - Tabela N  → bordas ABERTAS lateralmente (top/bottom DOUBLE, sem
 *     verticais; insideH single);
 *   - sem rótulo reconhecível → padrão Quadro (fechado).
 *
 * Qualquer mudança nessas regras precisa de atualização EXPLÍCITA deste teste.
 */
import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";

const FIELDS = {
  ...emptyAcademicFields(),
  workType: "resumo_expandido_cpg" as const,
  author: "Autor Único",
  title: "Trava de Bordas",
};

async function getDocumentXml(editorText: string): Promise<string> {
  const blob = await generateCpgDocxBlob({ fields: { ...FIELDS }, editorText });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}

interface TableBorders {
  top: string | null;
  left: string | null;
  bottom: string | null;
  right: string | null;
  insideH: string | null;
  insideV: string | null;
}

function extractBorders(xml: string, tableIndex: number): TableBorders | null {
  const tables = xml.match(/<w:tbl>[\s\S]*?<\/w:tbl>/g) ?? [];
  const tbl = tables[tableIndex];
  if (!tbl) return null;
  const borders = tbl.match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/)?.[0];
  if (!borders) return null;
  const val = (tag: string): string | null => borders.match(new RegExp(`<w:${tag}[^>]*w:val="([^"]+)"`))?.[1] ?? null;
  return { top: val("top"), left: val("left"), bottom: val("bottom"), right: val("right"), insideH: val("insideH"), insideV: val("insideV") };
}

/** Localiza o índice da tabela que segue a legenda com o rótulo dado. */
function tableIndexAfterCaption(xml: string, label: RegExp): number {
  const captionMatch = xml.match(label);
  if (!captionMatch) return -1;
  const after = xml.slice(captionMatch.index ?? 0);
  const beforeCount = (xml.slice(0, captionMatch.index ?? 0).match(/<w:tbl>/g) ?? []).length;
  const tablesAll = (xml.match(/<w:tbl>/g) ?? []).length;
  void after;
  void tablesAll;
  return beforeCount; // a próxima <w:tbl> após a legenda é a de índice beforeCount
}

function expectClosed(b: TableBorders, what: string): void {
  for (const side of ["top", "left", "bottom", "right", "insideH", "insideV"] as const) {
    expect(b[side], `${what}: lado ${side} deve ser single (fechado)`).toBe("single");
  }
}

function expectOpenTabela(b: TableBorders, what: string): void {
  expect(b.top, `${what}: topo deve ser double`).toBe("double");
  expect(b.bottom, `${what}: rodapé deve ser double`).toBe("double");
  expect(b.left, `${what}: esquerda deve ser none (aberta)`).toBe("none");
  expect(b.right, `${what}: direita deve ser none (aberta)`).toBe("none");
  expect(b.insideV, `${what}: verticais internas devem ser none`).toBe("none");
  expect(b.insideH, `${what}: horizontais internas devem ser single`).toBe("single");
}

describe("TRAVA: bordas Quadro fechadas / Tabela abertas no CPG (§3.2.10)", () => {
  it("imported table rotulada 'Quadro 1' tem bordas fechadas", async () => {
    const xml = await getDocumentXml("Texto antes.\n\nQuadro 1 - Sintese\nA | B | C\n1 | 2 | 3\nFonte: Teste.");
    const idx = tableIndexAfterCaption(xml, /Quadro 1/);
    expect(idx).toBeGreaterThanOrEqual(0);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectClosed(b!, "Quadro 1 (importada)");
  });

  it("imported table rotulada 'Tabela 1' tem bordas abertas (dupla topo/rodapé)", async () => {
    const xml = await getDocumentXml("Texto antes.\n\nTabela 1 - Medicoes\nA | B | C\n1 | 2 | 3\nFonte: Teste.");
    const idx = tableIndexAfterCaption(xml, /Tabela 1/);
    expect(idx).toBeGreaterThanOrEqual(0);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectOpenTabela(b!, "Tabela 1 (importada)");
  });

  it("tabela do editor rotulada 'Quadro 2' tem bordas fechadas", async () => {
    const xml = await getDocumentXml("Intro.\n\nQuadro 2 - Classificacao\nEixo | Achado\nCTSA | Critica\nFonte: Autores.");
    const idx = tableIndexAfterCaption(xml, /Quadro 2/);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectClosed(b!, "Quadro 2 (editor)");
  });

  it("tabela do editor rotulada 'Tabela 2' tem bordas abertas", async () => {
    const xml = await getDocumentXml("Intro.\n\nTabela 2 - Dados\nTrat | Valor\nA1 | 10\nFonte: Autores.");
    const idx = tableIndexAfterCaption(xml, /Tabela 2/);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectOpenTabela(b!, "Tabela 2 (editor)");
  });

  it("bloco tabbed 'Quadro 3' (markdown pipes) tem bordas fechadas", async () => {
    const xml = await getDocumentXml("Quadro 3 - Consistencia\nX | Y\n1 | 2\n3 | 4\nFonte: Teste.");
    const idx = tableIndexAfterCaption(xml, /Quadro 3/);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectClosed(b!, "Quadro 3 (tabbed)");
  });

  it("tabela importada SEM rotulo reconhecivel usa padrao fechado (Quadro)", async () => {
    // caption sem "Tabela N"/"Quadro N" — convenção de tabbedTableBlock: fechado
    const xml = await getDocumentXml("Intro.\n\nTabela de resultados obtidos\nA | B\n1 | 2\nFonte: Teste.");
    const idx = tableIndexAfterCaption(xml, /Tabela de resultados/);
    const b = extractBorders(xml, idx);
    expect(b).not.toBeNull();
    expectClosed(b!, "sem rótulo (padrão fechado)");
  });
});
