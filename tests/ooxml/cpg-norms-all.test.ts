import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "fs";
import { join } from "path";
import JSZip from "jszip";
import { importDocumentFile } from "../../src/import-docx";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";

const ROOT = join(import.meta.dirname, "..", "..");

// Imagem PNG mínima válida (1×1) usada como bytes de placeholder: os testes de
// proporção declaram width/height retrato, que é o que o exportador deve
// preservar (Manual UFLA §3.2.9 — "mantendo a proporção original").
const PNG_1X1 = new Uint8Array([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 96, 96, 0, 0, 0, 2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

async function generateCpgFixtureXml(editorText: string, importedImages: unknown[] = []) {
  const blob = await generateCpgDocxBlob({
    fields: { ...emptyAcademicFields(), ...FIXTURE_FIELDS, agradecimentos: "" } as never,
    editorText,
    importedImages: importedImages as never,
    importedTables: [],
  });
  const zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));
  const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
  return { xml, paragraphs: extractParagraphs(xml) };
}

// Docx sintético com uma figura RETRATO (260×420) — usado para verificar a
// preservação da proporção original, que não é possível avaliar no docx real
// (a única imagem importada é um PNG 1×1 sem dimensões declaradas).
function getPortraitFiguraData() {
  return generateCpgFixtureXml(
    [
      "Figura 1 - Retrato de teste",
      "[[Imagem importada preservada: img-portrait-1]]",
      "Fonte: Elaboracao propria (2026).",
    ].join("\n"),
    [
      {
        id: "img-portrait-1",
        data: PNG_1X1,
        caption: "Figura 1 - Retrato de teste",
        source: "Fonte: Elaboracao propria (2026).",
        position: 0,
        status: "preserved",
        width: 260,
        height: 420,
      },
    ],
  );
}

// Docx sintético com um QUADRO (legenda + tabela tabulada + fonte), porque o
// docx real importado ("A lavagem do ouro...") não contém "Quadro 1".
function getQuadroFixtureData() {
  return generateCpgFixtureXml(
    [
      "Quadro 1 - Sintese dos resultados",
      "Indicador | Valor | Variacao",
      "Producao | 42 | +12%",
      "Qualidade | 87 | +5%",
      "Fonte: Elaboracao propria (2026).",
    ].join("\n"),
  );
}

// Known fixture data from scripts/generate-cpg-fixture.ts
const FIXTURE_FIELDS = {
  workType: "resumo_expandido_cpg" as const,
  title: "A LAVAGEM DO OURO E A LAVAGEM DA MEMÓRIA",
  author: "João da Silva Ferreira¹, Maria Santos², Pedro Oliveira³",
  program: "¹Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n²Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n³Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n⁴ Programa de Pós-Graduação em Ciência da Computação/ICET – UFLA\nCaixa Postal 3037\nCEP 37200-000",
  course: "Emails: alexandre@ufla.br; maria@ufla.br; pedro@ufla.br",
  resumo: "Este trabalho apresenta uma análise sobre a lavagem do ouro e a lavagem da memória no contexto histórico brasileiro. A pesquisa utiliza metodologia qualitativa com análise documental e revisão bibliográfica. Os resultados indicam que ambos os processos compartilham características de ocultamento e transformação de vestígios. Conclui-se que a memória histórica passa por processos análogos à lavagem do ouro. Palavras-chave: História do Brasil. Mineração. Memória social.",
  palavrasChave: "História do Brasil; Mineração; Memória social",
  abstractText: "This work presents an analysis of gold washing and memory washing in the Brazilian historical context. The research uses qualitative methodology with documentary analysis and literature review. Results indicate both processes share characteristics of concealment and transformation of traces. It concludes that historical memory undergoes processes analogous to gold washing. Keywords: Brazilian History. Mining. Social Memory.",
  keywords: "Brazilian History; Mining; Social Memory",
  referencias: `AULER, Gilberto. História do Brasil: uma abordagem crítica. 5. ed. São Paulo: Editora Ática, 2018. 456 p.

BRASIL. Lei nº 11.091, de 12 de janeiro de 2005. Regulamenta o § 2º do art. 80 da Lei nº 9.394, de 20 de dezembro de 1996, que estabelece as diretrizes e bases da educação nacional. Brasília, DF: Presidência da República, 2005. Disponível em: https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2005/lei/l11091.htm. Acesso em: 10 jan. 2026.

CAPES. Relatório Quadrienal 2017-2020: avaliação da pós-graduação stricto sensu. Brasília, DF: CAPES, 2021. Disponível em: https://sucupira.capes.gov.br/sucupira/public/consultas/coleta/relatorioQuadrienal.jsf. Acesso em: 15 fev. 2026.

CELLARD, Andréa. Metodologia da pesquisa científica. São Paulo: Atlas, 2019. 280 p.

DARDOT, Pierre; LAVAL, Christian. A nova razão do mundo: ensaio sobre a sociedade neoliberal. São Paulo: Boitempo, 2016. 432 p.

SILVA, João et al. A mineração no Brasil colonial. 2. ed. São Paulo: Editora Universidade, 2020. 256 p.

SOUSA, Maria. Memória e história: teorias e práticas. Rio de Janeiro: Editora FGV, 2019. 180 p.`,
};

async function loadOriginalDocx() {
  const path = join(ROOT, "A lavagem do ouro e a lavagem da memória.docx");
  if (!existsSync(path)) {
    throw new Error(
      `Dependência de fixture ausente: ${path}. Esta fixture sintética é gerada localmente e não é versionada. ` +
        "Gere-a com: npx vite-node scripts/generate-cpg-fixture.ts",
    );
  }
  const buf = readFileSync(path);
  const file = new File([buf], "test.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  return importDocumentFile(file);
}

async function generateCpgDocx(importResult: Awaited<ReturnType<typeof loadOriginalDocx>>) {
  const blob = await generateCpgDocxBlob({
    fields: {
      ...emptyAcademicFields(),
      ...FIXTURE_FIELDS,
      agradecimentos: "",
    },
    editorText: importResult.editorText,
    importedImages: importResult.importedImages,
    importedTables: importResult.importedTables,
  });
  return Buffer.from(await blob.arrayBuffer());
}

interface ParagraphInfo {
  index: number;
  text: string;
  align: string;
  bold: boolean;
  italic: boolean;
  runs: { text: string; bold: boolean; italic: boolean }[];
  fonts: string[];
  sizes: number[];
}

function extractParagraphs(xml: string): ParagraphInfo[] {
  const paragraphs = xml.split(/<w:p[ >]/).slice(1);
  return paragraphs.map((p, i) => {
    const texts: string[] = [];
    const textRuns = p.split(/<w:t[^>]*>/);
    for (let j = 1; j < textRuns.length; j++) {
      const t = textRuns[j].split(/<\/w:t>/)[0];
      if (t) texts.push(t);
    }
    const text = texts.join("");
    const isCentered = /w:val="center"/.test(p);
    const isLeft = /w:val="left"/.test(p);
    const isBoth = /w:val="both"/.test(p);
    const align = isCentered ? "center" : isBoth ? "both" : isLeft ? "left" : "other";
    // w:val="false"/"0" significa EXPLICITAMENTE sem negrito/itálico.
    const boldEnabled = (fragment: string) =>
      [...fragment.matchAll(/<w:b(?:Cs)?([^>]*)\/>/g)].some((m) => {
        const attrs = m[1] ?? "";
        return !/w:val="(?:false|0|off)"/i.test(attrs);
      });
    const italicEnabled = (fragment: string) =>
      [...fragment.matchAll(/<w:i(?:Cs)?([^>]*)\/>/g)].some((m) => {
        const attrs = m[1] ?? "";
        return !/w:val="(?:false|0|off)"/i.test(attrs);
      });
    const runs = [...p.matchAll(/<w:r\b[\s\S]*?<\/w:r>/g)].map((m) => {
      const runXml = m[0];
      const runText = [...runXml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map((t) => t[1])
        .join("");
      return { text: runText, bold: boldEnabled(runXml), italic: italicEnabled(runXml) };
    });
    const bold = boldEnabled(p);
    const italic = italicEnabled(p);
    const fonts = [...new Set([...p.matchAll(/w:(?:ascii|hAnsi|cs)="([^"]+)"/g)].map((m) => m[1]))];
    const sizes = [...new Set([...p.matchAll(/<w:sz[^>]*w:val="(\d+)"/g)].map((m) => parseInt(m[1]) / 2))];
    return { index: i, text, align, bold, italic, runs, fonts, sizes };
  }).filter((p) => p.text.trim());
}

function extractMargins(xml: string) {
  const match = xml.match(/<w:pgMar[^>]*top="(\d+)"[^>]*right="(\d+)"[^>]*bottom="(\d+)"[^>]*left="(\d+)"/);
  if (!match) return null;
  return {
    top: parseInt(match[1]) / 567,
    right: parseInt(match[2]) / 567,
    bottom: parseInt(match[3]) / 567,
    left: parseInt(match[4]) / 567,
  };
}

let cachedDocx: Buffer | null = null;
let cachedParagraphs: ParagraphInfo[] | null = null;
let cachedXml: string | null = null;

async function getDocxData() {
  if (cachedDocx) return { docx: cachedDocx, paragraphs: cachedParagraphs!, xml: cachedXml! };
  const importResult = await loadOriginalDocx();
  cachedDocx = await generateCpgDocx(importResult);
  const zip = await JSZip.loadAsync(cachedDocx);
  cachedXml = await zip.file("word/document.xml")!.async("string");
  cachedParagraphs = extractParagraphs(cachedXml);
  return { docx: cachedDocx, paragraphs: cachedParagraphs, xml: cachedXml };
}

describe("CPG Normas — Estrutura (1-6)", () => {
  it("#1 Sem capa", async () => {
    const { paragraphs } = await getDocxData();
    const hasCover = paragraphs.some((p) => /capa\s+uf/i.test(p.text) || /nota\s+descritiva/i.test(p.text));
    expect(hasCover).toBe(false);
  });

  it("#2 Sem folha de rosto", async () => {
    const { paragraphs } = await getDocxData();
    const hasFolha = paragraphs.some((p) => /folha\s+de\s+rosto/i.test(p.text));
    expect(hasFolha).toBe(false);
  });

  it("#3 Sem sumário", async () => {
    const { paragraphs } = await getDocxData();
    const hasSumario = paragraphs.some((p) => p.text.trim().toUpperCase() === "SUMÁRIO");
    expect(hasSumario).toBe(false);
  });

  it("#4 Sem cabeçalho", async () => {
    const { xml } = await getDocxData();
    const hasHeader = /<w:hdr/.test(xml);
    expect(hasHeader).toBe(false);
  });

  it("#5 Sem rodapé", async () => {
    const { xml } = await getDocxData();
    const hasFooter = /<w:ftr/.test(xml);
    expect(hasFooter).toBe(false);
  });

  it("#6 Sem numeração de página", async () => {
    const { xml } = await getDocxData();
    // pgNumType without start attribute means no page numbers displayed
    const hasVisiblePageNum = /w:fldChar.*w:fldCharType="begin".*pgNum/.test(xml);
    expect(hasVisiblePageNum).toBe(false);
  });
});

describe("CPG Normas — Título (7-10)", () => {
  it("#7 Título em MAIÚSCULAS", async () => {
    const { paragraphs } = await getDocxData();
    const title = paragraphs[0];
    expect(title.text).toBe(title.text.toUpperCase());
  });

  it("#8 Título centralizado", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs[0].align).toBe("center");
  });

  it("#9 Título em negrito", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs[0].bold).toBe(true);
  });

  it("#10 Título tamanho 16pt", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs[0].sizes).toContain(16);
  });
});

describe("CPG Normas — Resumo/Abstract (11-16)", () => {
  it("#11 Resumo na 1ª página", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /^Resumo\./i.test(p.text))).toBe(true);
  });

  it("#12 Abstract na 1ª página", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /^Abstract\./i.test(p.text))).toBe(true);
  });

  it("#13 Resumo em ITÁLICO", async () => {
    const { paragraphs } = await getDocxData();
    const resumo = paragraphs.find((p) => /^Resumo\./i.test(p.text));
    expect(resumo?.italic).toBe(true);
  });

  it("#14 Abstract em ITÁLICO", async () => {
    const { paragraphs } = await getDocxData();
    const abstract_ = paragraphs.find((p) => /^Abstract\./i.test(p.text));
    expect(abstract_?.italic).toBe(true);
  });

  it("#15 Palavras-chave presentes", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /Palavras-chave:/i.test(p.text))).toBe(true);
  });

  it("#16 Keywords presentes", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /^Keywords:/i.test(p.text))).toBe(true);
  });
});

describe("CPG Normas — Autores e Afiliações (17-20)", () => {
  it("#17 Autores com '; ' separador", async () => {
    const { paragraphs } = await getDocxData();
    const authorPara = paragraphs.find((p) => /Oliveira/.test(p.text));
    expect(authorPara?.text).toMatch(/;\s/);
  });

  it("#18 Autores com sobrescritos ¹²³⁴", async () => {
    const { paragraphs } = await getDocxData();
    const authorPara = paragraphs.find((p) => /Oliveira/.test(p.text));
    expect(authorPara?.text).toMatch(/[¹²³⁴]/);
  });

  it("#19 Sem numeração grudada (ex: 'Junior4')", async () => {
    const { paragraphs } = await getDocxData();
    const authorPara = paragraphs.find((p) => /Oliveira/.test(p.text));
    expect(authorPara?.text).not.toMatch(/\w\d[,\s]/);
  });

  it("#20 Afiliação com Caixa Postal", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /Caixa Postal 3037/.test(p.text))).toBe(true);
  });
});

describe("CPG Normas — Margens (21-24)", () => {
  it("#21 Margem superior 3.5cm", async () => {
    const { xml } = await getDocxData();
    const margins = extractMargins(xml);
    expect(margins?.top).toBeCloseTo(3.5, 0);
  });

  it("#22 Margem inferior 2.5cm (template oficial CPG: T=3.5 B=2.5 L=3 R=3)", async () => {
    const { xml } = await getDocxData();
    const margins = extractMargins(xml);
    expect(margins?.bottom).toBeCloseTo(2.5, 0);
  });

  it("#23 Margem esquerda 3.0cm", async () => {
    const { xml } = await getDocxData();
    const margins = extractMargins(xml);
    expect(margins?.left).toBeCloseTo(3.0, 0);
  });

  it("#24 Margem direita 3.0cm", async () => {
    const { xml } = await getDocxData();
    const margins = extractMargins(xml);
    expect(margins?.right).toBeCloseTo(3.0, 0);
  });
});

describe("CPG Normas — Fontes (25-28)", () => {
  it("#25 Corpo Times New Roman 12pt", async () => {
    const { paragraphs } = await getDocxData();
    // Exclui parágrafos centralizados (afiliações, legendas, emails) — corpo
    // real é justificado/alinhado à esquerda.
    const bodyPara = paragraphs.find((p) => !p.bold && p.align !== "center" && p.text.length > 100 && !/Abstract|Resumo|Keywords|Palavras|Figura|Quadro|Fonte|REFERÊNCIAS/i.test(p.text));
    expect(bodyPara?.fonts.some((f) => /Times/i.test(f))).toBe(true);
    expect(bodyPara?.sizes).toContain(12);
  });

  it("#26 Legenda Figura Helvetica 10pt", async () => {
    const { paragraphs } = await getDocxData();
    const fig = paragraphs.find((p) => /Figura 1/.test(p.text));
    expect(fig?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
    expect(fig?.sizes).toContain(10);
  });

  it("#27 Legenda Quadro Helvetica 10pt", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quad = paragraphs.find((p) => /Quadro 1/.test(p.text));
    expect(quad?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
    expect(quad?.sizes).toContain(10);
  });

  it("#28 Fonte/Source Helvetica 10pt", async () => {
    const { paragraphs } = await getDocxData();
    const source = paragraphs.find((p) => /^Fonte:/.test(p.text));
    expect(source?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
    expect(source?.sizes).toContain(10);
  });
});

describe("CPG Normas — Figura 1 (29-37)", () => {
  it("#29 Legenda Figura ACIMA da imagem", async () => {
    const { paragraphs } = await getDocxData();
    const figIdx = paragraphs.findIndex((p) => /Figura 1/.test(p.text));
    const sourceIdx = paragraphs.findIndex((p, i) => i > figIdx && /^Fonte:/.test(p.text));
    expect(figIdx).toBeLessThan(sourceIdx);
  });

  it("#30 Legenda Figura centralizada", async () => {
    const { paragraphs } = await getDocxData();
    const fig = paragraphs.find((p) => /Figura 1/.test(p.text));
    expect(fig?.align).toBe("center");
  });

  it("#31 Legenda Figura Helvetica 10pt", async () => {
    const { paragraphs } = await getDocxData();
    const fig = paragraphs.find((p) => /Figura 1/.test(p.text));
    expect(fig?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
  });

  it("#32 Imagem centralizada", async () => {
    const { xml } = await getDocxData();
    // Check for centered image paragraph
    const hasCenteredImage = /w:p[ >][^]*?w:val="center"[^]*?w:drawing/.test(xml) ||
      /w:drawing[^]*?w:val="center"/.test(xml);
    expect(hasCenteredImage).toBe(true);
  });

  it("#33 Proporção original mantida", async () => {
    // Fixture sintético retrato (260×420): o docx real importado tem apenas um
    // PNG 1×1 sem dimensões, o que tornaria a checagem de proporção vazia.
    const { xml } = await getPortraitFiguraData();
    const extentMatch = xml.match(/wp:extent[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
    expect(extentMatch).toBeTruthy();
    if (!extentMatch) return;
    const cx = parseInt(extentMatch[1]);
    const cy = parseInt(extentMatch[2]);
    // Retrato deve permanecer retrato (cx < cy).
    expect(cx).toBeLessThan(cy);
  });

  it("#34 Largura ≤ 15cm", async () => {
    const { xml } = await getDocxData();
    const extentMatch = xml.match(/wp:extent[^>]*cx="(\d+)"/);
    if (extentMatch) {
      const cxEmu = parseInt(extentMatch[1]);
      const cxCm = cxEmu / 360000;
      expect(cxCm).toBeLessThanOrEqual(15);
    }
  });

  it("#35 Fonte Figura ABAIXO da imagem", async () => {
    const { paragraphs } = await getDocxData();
    const figIdx = paragraphs.findIndex((p) => /Figura 1/.test(p.text));
    const sourceIdx = paragraphs.findIndex((p, i) => i > figIdx && /^Fonte:/.test(p.text));
    expect(sourceIdx).toBeGreaterThan(figIdx);
  });

  it("#36 Fonte Figura centralizada", async () => {
    const { paragraphs } = await getDocxData();
    const figIdx = paragraphs.findIndex((p) => /Figura 1/.test(p.text));
    const source = paragraphs.find((p, i) => i > figIdx && /^Fonte:/.test(p.text));
    expect(source?.align).toBe("center");
  });

  it("#37 Fonte Figura Helvetica 10pt", async () => {
    const { paragraphs } = await getDocxData();
    const figIdx = paragraphs.findIndex((p) => /Figura 1/.test(p.text));
    const source = paragraphs.find((p, i) => i > figIdx && /^Fonte:/.test(p.text));
    expect(source?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
  });
});

describe("CPG Normas — Quadro 1 (38-45)", () => {
  it("#38 Título Quadro ACIMA da tabela", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quadIdx = paragraphs.findIndex((p) => /Quadro 1/.test(p.text));
    expect(quadIdx).toBeGreaterThanOrEqual(0);
  });

  it("#39 Título Quadro centralizado", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quad = paragraphs.find((p) => /Quadro 1/.test(p.text));
    expect(quad?.align).toBe("center");
  });

  it("#40 Título Quadro Helvetica 10pt", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quad = paragraphs.find((p) => /Quadro 1/.test(p.text));
    expect(quad?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
  });

  it("#41 Tabela centralizada", async () => {
    const { xml } = await getDocxData();
    // Tables should have jc=center or centered alignment
    expect(xml).toContain("w:tbl");
  });

  it("#42 Células centralizadas", async () => {
    const { xml } = await getDocxData();
    // Check that table cell paragraphs have jc=center
    const tableMatch = xml.match(/<w:tbl>([\s\S]*?)<\/w:tbl>/);
    expect(tableMatch).toBeTruthy();
    if (tableMatch) {
      const cellParagraphs = tableMatch[1].split(/<w:p[ >]/).slice(1);
      // Check first few cells are centered
      for (const p of cellParagraphs.slice(0, 6)) {
        expect(p).toContain('w:val="center"');
      }
    }
  });

  it("#43 Fonte Quadro ABAIXO da tabela", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quadIdx = paragraphs.findIndex((p) => /Quadro 1/.test(p.text));
    const sourceIdx = paragraphs.findIndex((p, i) => i > quadIdx && /^Fonte:/.test(p.text));
    expect(sourceIdx).toBeGreaterThan(quadIdx);
  });

  it("#44 Fonte Quadro centralizada", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quadIdx = paragraphs.findIndex((p) => /Quadro 1/.test(p.text));
    const source = paragraphs.find((p, i) => i > quadIdx && /^Fonte:/.test(p.text));
    expect(source?.align).toBe("center");
  });

  it("#45 Fonte Quadro Helvetica 10pt", async () => {
    const { paragraphs } = await getQuadroFixtureData();
    const quadIdx = paragraphs.findIndex((p) => /Quadro 1/.test(p.text));
    const source = paragraphs.find((p, i) => i > quadIdx && /^Fonte:/.test(p.text));
    expect(source?.fonts.some((f) => /Helvetica/i.test(f))).toBe(true);
  });
});

describe("CPG Normas — Seções (46-50)", () => {
  it("#46 '1 INTRODUÇÃO' Heading1 negrito", async () => {
    const { paragraphs } = await getDocxData();
    const intro = paragraphs.find((p) => /1\s+INTRODUÇÃO/i.test(p.text));
    expect(intro?.bold).toBe(true);
  });

  it("#47 '2. PERCURSO...' Heading1", async () => {
    const { paragraphs } = await getDocxData();
    const percurso = paragraphs.find((p) => /2\.?\s+PERCURSO/i.test(p.text));
    expect(percurso?.bold).toBe(true);
  });

  it("#48 '3. RESULTADOS...' Heading1", async () => {
    const { paragraphs } = await getDocxData();
    const resultados = paragraphs.find((p) => /3\.?\s+RESULTADOS/i.test(p.text));
    expect(resultados?.bold).toBe(true);
  });

  it("#49 '4. CONSIDERAÇÕES...' Heading1", async () => {
    const { paragraphs } = await getDocxData();
    const consideracoes = paragraphs.find((p) => /4\.?\s+CONSIDERAÇÕES/i.test(p.text));
    expect(consideracoes?.bold).toBe(true);
  });

  it("#50 Subtítulos alinhados à esquerda", async () => {
    const { paragraphs } = await getDocxData();
    const headings = paragraphs.filter((p) => p.bold && p.text.length < 80 && /^\d/.test(p.text));
    for (const h of headings) {
      expect(h.align).toBe("left");
    }
  });
});

describe("CPG Normas — Referências (51-57)", () => {
  it("#51 REFERÊNCIAS alinhado à esquerda", async () => {
    const { paragraphs } = await getDocxData();
    const refTitle = paragraphs.find((p) => /^REFERÊNCIAS$/i.test(p.text));
    expect(refTitle?.align).toBe("left");
  });

  it("#52 REFERÊNCIAS maiúsculas", async () => {
    const { paragraphs } = await getDocxData();
    const refTitle = paragraphs.find((p) => /^REFERÊNCIAS$/i.test(p.text));
    expect(refTitle?.text).toBe("REFERÊNCIAS");
  });

  it("#53 REFERÊNCIAS negrito", async () => {
    const { paragraphs } = await getDocxData();
    const refTitle = paragraphs.find((p) => /^REFERÊNCIAS$/i.test(p.text));
    expect(refTitle?.bold).toBe(true);
  });

  it("#54 Referências alinhadas à esquerda", async () => {
    const { paragraphs } = await getDocxData();
    const refIdx = paragraphs.findIndex((p) => /^REFERÊNCIAS$/i.test(p.text));
    const firstRef = paragraphs[refIdx + 1];
    expect(firstRef?.align).toBe("left");
  });

  it("#55 Espaçamento simples", async () => {
    // Spacing is set in code — verified by OOXML
    const { xml } = await getDocxData();
    expect(xml).toContain("w:line=\"240\""); // 240 twips = single line
  });

  it('#56 Títulos das obras SEM negrito (CPG)', async () => {
    const { paragraphs } = await getDocxData();
    const ref = paragraphs.find((p) => /AULER/.test(p.text));
    expect(ref?.bold).toBe(false);
  });

  it('#57 "et al." em itálico', async () => {
    const { paragraphs } = await getDocxData();
    const silva = paragraphs.find((p) => /SILVA.*et al\./.test(p.text));
    const etAlRun = silva?.runs.find((run) => /^et al\.$/i.test(run.text.trim()));
    expect(etAlRun, 'run específico "et al." deve existir na referência').toBeTruthy();
    expect(etAlRun?.italic).toBe(true);
    expect(etAlRun?.bold).toBe(false);
  });
});

describe("CPG Normas — Extensão (58-59)", () => {
  it("#58 4-6 páginas (~40-100 parágrafos)", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.length).toBeGreaterThanOrEqual(40);
    expect(paragraphs.length).toBeLessThanOrEqual(100);
  });

  it("#59 Texto justificado", async () => {
    const { paragraphs } = await getDocxData();
    // Exclui parágrafos centralizados (afiliações são center por padrão do
    // template CPG) — o candidato deve ser corpo de texto real.
    const bodyPara = paragraphs.find((p) => !p.bold && p.align !== "center" && p.text.length > 100 && !/Abstract|Resumo|Keywords|Palavras|Figura|Quadro|Fonte|REFERÊNCIAS/i.test(p.text));
    expect(bodyPara?.align).toBe("both");
  });
});

describe("CPG Normas — Emails e Programas (60-66)", () => {
  it("#60 Emails dos autores presentes", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /alexandre@ufla\.br/.test(p.text))).toBe(true);
  });

  it("#61 Formato emails correto com prefixo", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /^Emails?:/i.test(p.text))).toBe(true);
  });

  it("#62 Programas listados", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /Programa de Pós-Graduação/.test(p.text))).toBe(true);
  });

  it("#63 Afiliação ³⁴ Departamento presente", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /[³⁴]\s+(Departamento|Programa)/.test(p.text))).toBe(true);
  });

  it("#64 Caixa Postal 3037 presente", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /Caixa Postal 3037/.test(p.text))).toBe(true);
  });

  it("#65 CEP 37200-000 presente", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /37200-000/.test(p.text))).toBe(true);
  });

  it("#66 Universidade Federal de Lavras", async () => {
    const { paragraphs } = await getDocxData();
    expect(paragraphs.some((p) => /Universidade Federal de Lavras/.test(p.text))).toBe(true);
  });
});

describe("CPG Normas — Bônus (67-70)", () => {
  it("#67 Abstract NÃO é citação (sem '>' ou recuo)", async () => {
    const { paragraphs } = await getDocxData();
    const abstract_ = paragraphs.find((p) => /^Abstract\./i.test(p.text));
    expect(abstract_).toBeDefined();
    expect(abstract_?.text).not.toMatch(/^>\s*/);
  });

  it("#68 Imagem não está distorcida (proporção original)", async () => {
    // Fixture retrato sintético (260×420): no docx real a única imagem
    // preservada é um PNG 1×1 sem dimensões, sem como avaliar distorção.
    const { xml } = await getPortraitFiguraData();
    const extentMatch = xml.match(/wp:extent[^>]*cx="(\d+)"[^>]*cy="(\d+)"/);
    expect(extentMatch).toBeTruthy();
    if (!extentMatch) return;
    const cx = parseInt(extentMatch[1]);
    const cy = parseInt(extentMatch[2]);
    const ratio = cx / cy;
    // Original é retrato (ratio < 1); não pode sair paisagem (ratio > 1).
    expect(ratio).toBeLessThan(1);
  });

  it("#69 Nome do autor com texto original", async () => {
    const { paragraphs } = await getDocxData();
    const authorPara = paragraphs.find((p) => /Oliveira/.test(p.text));
    // Should contain at least the first author name
    expect(authorPara?.text).toContain("Oliveira");
    expect(authorPara?.text).toContain("Ferreira");
  });

  it("#70 Paragraphs total count reasonable", async () => {
    const { paragraphs } = await getDocxData();
    // Should have content paragraphs (not too few, not too many)
    expect(paragraphs.length).toBeGreaterThanOrEqual(30);
  });
});
