import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { generateArticleDocxBlob } from "../../src/export-article-docx";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields, type AcademicFields } from "../../src/ufla-rules";

async function documentXml(blob: Blob): Promise<string> {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return (await zip.file("word/document.xml")!.async("text"));
}

function paragraphs(xml: string): string[] {
  return xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
}

function hasBold(xml: string): boolean {
  return /<w:b\s*\/>|<w:b\b(?=[^>]*w:val="(?:1|true|on)")/.test(xml);
}

const baseFields: AcademicFields = {
  ...emptyAcademicFields(),
  author: "Maria Silva",
  title: "Titulo de teste",
  location: "Lavras - MG",
  year: "2026",
  resumo: "Resumo.",
  palavrasChave: "cafe; qualidade",
  abstractText: "Abstract.",
  keywords: "coffee; quality",
  referencias: "SILVA, M. Qualidade do cafe. Lavras: UFLA, 2024.",
};

describe("C-02: campos de conteudo chegam ao DOCX de Artigo e CPG", () => {
  it("Artigo incorpora introducao, conclusao e campos de secao preenchidos", async () => {
    const xml = await documentXml(
      await generateArticleDocxBlob({
        fields: {
          ...baseFields,
          workType: "artigo",
          introducao: "MARCADOR_INTRO_ARTIGO",
          conclusao: "MARCADOR_CONCLUSAO_ARTIGO",
          metodologia: "MARCADOR_METODOLOGIA_ARTIGO",
          objetivoGeral: "MARCADOR_OBJETIVO_ARTIGO",
          justificativa: "MARCADOR_JUSTIFICATIVA_ARTIGO",
        },
        editorText: "# Outra secao\nTexto comum.",
      }),
    );

    for (const marker of [
      "MARCADOR_INTRO_ARTIGO",
      "MARCADOR_CONCLUSAO_ARTIGO",
      "MARCADOR_METODOLOGIA_ARTIGO",
      "MARCADOR_OBJETIVO_ARTIGO",
      "MARCADOR_JUSTIFICATIVA_ARTIGO",
    ]) {
      expect(xml).toContain(marker);
    }
  });

  it("Artigo nao duplica secao quando o editor ja traz o titulo", async () => {
    const xml = await documentXml(
      await generateArticleDocxBlob({
        fields: { ...baseFields, workType: "artigo", introducao: "TEXTO_DO_CAMPO" },
        editorText: "# 1 INTRODUCAO\nTexto do editor.",
      }),
    );

    expect(xml).not.toContain("TEXTO_DO_CAMPO");
    expect((xml.match(/INTRODUCAO/g) ?? []).length).toBe(1);
  });

  it("CPG incorpora introducao e conclusao no corpo", async () => {
    const xml = await documentXml(
      await generateCpgDocxBlob({
        fields: {
          ...baseFields,
          workType: "resumo_expandido_cpg",
          program: "Universidade Federal de Lavras\nPrograma de Pos-Graduacao",
          course: "maria@ufla.br",
          introducao: "MARCADOR_INTRO_CPG",
          conclusao: "MARCADOR_CONCLUSAO_CPG",
        },
        editorText: "# Outra secao\nTexto comum.",
      }),
    );

    expect(xml).toContain("MARCADOR_INTRO_CPG");
    expect(xml).toContain("MARCADOR_CONCLUSAO_CPG");
  });

  it("CPG emite aviso explicito para campo nao aplicavel em vez de descartar em silencio", async () => {
    const warnings: string[] = [];
    await generateCpgDocxBlob({
      fields: { ...baseFields, workType: "resumo_expandido_cpg", anexos: "ANEXO_NAO_APLICAVEL" },
      editorText: "# Outra secao\nTexto comum.",
      onWarning: (message) => warnings.push(message),
    });

    expect(warnings.some((message) => message.includes("Anexos"))).toBe(true);
  });
});

describe("C-01: negrito das referencias isolado por exportador", () => {
  it("Artigo mantem <w:b/> no destaque da referencia", async () => {
    const xml = await documentXml(
      await generateArticleDocxBlob({
        fields: { ...baseFields, workType: "artigo" },
        editorText: "# Outra secao\nTexto comum.",
      }),
    );
    const reference = paragraphs(xml).find((p) => p.includes('w:val="ufla_referencia"')) ?? "";

    expect(reference).toContain("SILVA, M.");
    expect(hasBold(reference)).toBe(true);
  });

  it("CPG mantem referencias sem negrito", async () => {
    const xml = await documentXml(
      await generateCpgDocxBlob({
        fields: { ...baseFields, workType: "resumo_expandido_cpg" },
        editorText: "# Outra secao\nTexto comum.",
      }),
    );
    const reference = paragraphs(xml).find((p) => p.includes("SILVA, M.")) ?? "";

    expect(reference).toBeTruthy();
    expect(hasBold(reference)).toBe(false);
  });
});
