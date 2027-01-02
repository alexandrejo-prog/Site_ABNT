import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { generateDocxBlob, structureArticleBasedBody, type EditorBlock } from "../../src/export-docx";
import { emptyAcademicFields, type AcademicFields } from "../../src/ufla-rules";

/**
 * Dissertação por artigos (variante — Manual UFLA Figura 3.23): o corpo ganha as
 * molduras automáticas PRIMEIRA PARTE / SEGUNDA PARTE – ARTIGOS / TERCEIRA PARTE,
 * os títulos de artigo entram no sumário (TOC do Word) e a lista de "Referências"
 * de cada artigo permanece dentro do próprio artigo (§5, pág. 91).
 */

function variantFields(overrides: Partial<AcademicFields> = {}): AcademicFields {
  return {
    ...emptyAcademicFields(),
    workType: "dissertacao",
    articleBasedFormat: true,
    author: "Maria Silva",
    title: "Dissertação por artigos de teste",
    program: "ECA",
    advisor: "Prof. Dr. João Souza",
    location: "Lavras - MG",
    year: "2026",
    resumo: "Resumo do trabalho de teste com extensão suficiente para os parâmetros usuais.",
    palavrasChave: "cafe ; qualidade",
    abstractText: "Test abstract with enough length for the usual parameters.",
    keywords: "coffee ; quality",
    referencias: "",
    ...overrides,
  };
}

const EDITOR_TEXT = [
  "# 1 INTRODUÇÃO GERAL",
  "Texto introdutório da primeira parte.",
  "SEGUNDA PARTE – ARTIGOS",
  "ARTIGO 1",
  "# 2 MÉTODO",
  "Método do primeiro artigo.",
  "# REFERÊNCIAS",
  "SILVA, M. Artigo um. Lavras: UFLA, 2024.",
  "COSTA, A. Referência do artigo um. Lavras: UFLA, 2023.",
  "ARTIGO 2",
  "# 3 MÉTODO",
  "Método do segundo artigo.",
  "# REFERÊNCIAS",
  "SOUZA, J. Artigo dois. Lavras: UFLA, 2025.",
  "TERCEIRA PARTE",
  "# 4 CONSIDERAÇÕES FINAIS",
  "Considerações finais integradoras.",
  "# REFERÊNCIAS",
  "ANDRADE, L. Lista geral da dissertação. Lavras: UFLA, 2022.",
].join("\n");

function block(type: EditorBlock["type"], text: string): EditorBlock {
  return { type, text } as EditorBlock;
}

function blockTexts(blocks: EditorBlock[]): string[] {
  return blocks.map((item) => item.text);
}

describe("estrutura da dissertação por artigos (moldura das partes)", () => {
  it("insere as três molduras de parte e mantém as referências de cada artigo no próprio artigo", () => {
    const { bodyBlocks, references } = structureArticleBasedBody(
      [
        block("heading1", "1 INTRODUÇÃO GERAL"),
        block("paragraph", "Texto introdutório da primeira parte."),
        block("paragraph", "SEGUNDA PARTE – ARTIGOS"),
        block("paragraph", "ARTIGO 1"),
        block("heading2", "2 MÉTODO"),
        block("paragraph", "Método do primeiro artigo."),
        block("heading1", "REFERÊNCIAS"),
        block("paragraph", "SILVA, M. Artigo um. Lavras: UFLA, 2024."),
        block("paragraph", "COSTA, A. Referência do artigo um. Lavras: UFLA, 2023."),
        block("paragraph", "ARTIGO 2"),
        block("heading2", "3 MÉTODO"),
        block("paragraph", "Método do segundo artigo."),
        block("heading1", "REFERÊNCIAS"),
        block("paragraph", "SOUZA, J. Artigo dois. Lavras: UFLA, 2025."),
        block("paragraph", "TERCEIRA PARTE"),
        block("heading1", "4 CONSIDERAÇÕES FINAIS"),
        block("paragraph", "Considerações finais integradoras."),
        block("heading1", "REFERÊNCIAS"),
        block("paragraph", "ANDRADE, L. Lista geral da dissertação. Lavras: UFLA, 2022."),
      ],
      variantFields(),
    );

    const texts = blockTexts(bodyBlocks);

    // Molduras automáticas, em ordem e como blocos de título (entram no TOC).
    const primeira = bodyBlocks.findIndex((item) => item.text === "PRIMEIRA PARTE");
    const segunda = bodyBlocks.findIndex((item) => item.text === "SEGUNDA PARTE – ARTIGOS");
    const terceira = bodyBlocks.findIndex((item) => item.text === "TERCEIRA PARTE");
    expect(primeira).toBe(0);
    expect(segunda).toBeGreaterThan(primeira);
    expect(terceira).toBeGreaterThan(segunda);
    for (const index of [primeira, segunda, terceira]) {
      expect(bodyBlocks[index].type).toBe("heading1");
    }

    // Artigos promovidos a título (aparecem no sumário sob a SEGUNDA PARTE).
    const artigo1 = texts.indexOf("ARTIGO 1");
    const artigo2 = texts.indexOf("ARTIGO 2");
    expect(bodyBlocks[artigo1].type).toBe("heading1");
    expect(bodyBlocks[artigo2].type).toBe("heading1");
    expect(artigo1).toBeGreaterThan(segunda);

    // Referências de cada artigo permanecem DENTRO do artigo (antes do próximo
    // título de artigo), como blocos de referência — não vão para a lista final.
    const ref1 = bodyBlocks.findIndex((item) => item.text === "SILVA, M. Artigo um. Lavras: UFLA, 2024.");
    const ref2 = bodyBlocks.findIndex((item) => item.text === "SOUZA, J. Artigo dois. Lavras: UFLA, 2025.");
    expect(ref1).toBeGreaterThan(artigo1);
    expect(ref1).toBeLessThan(artigo2);
    expect(bodyBlocks[ref1].type).toBe("reference");
    expect(ref2).toBeGreaterThan(artigo2);
    expect(ref2).toBeLessThan(terceira);
    expect(bodyBlocks[ref2].type).toBe("reference");

    // Só a lista GERAL (fora dos artigos) vai para a seção final de referências.
    expect(references).toEqual(["ANDRADE, L. Lista geral da dissertação. Lavras: UFLA, 2022."]);
  });

  it("não duplica molduras escritas pelo usuário nem reordena o conteúdo", () => {
    const { bodyBlocks } = structureArticleBasedBody(
      [
        block("paragraph", "PRIMEIRA PARTE"),
        block("heading1", "1 INTRODUÇÃO GERAL"),
        block("paragraph", "Texto da introdução."),
        block("paragraph", "SEGUNDA PARTE – ARTIGOS"),
        block("paragraph", "ARTIGO 1 – Título do artigo"),
        block("paragraph", "Corpo do artigo."),
        block("heading1", "REFERÊNCIAS"),
        block("paragraph", "SILVA, M. Artigo um. Lavras: UFLA, 2024."),
        block("paragraph", "TERCEIRA PARTE"),
        block("heading1", "4 CONSIDERAÇÕES FINAIS"),
        block("paragraph", "Fim."),
      ],
      variantFields(),
    );

    const texts = blockTexts(bodyBlocks);
    expect(texts.filter((text) => text === "PRIMEIRA PARTE")).toHaveLength(1);
    expect(texts.filter((text) => text === "SEGUNDA PARTE – ARTIGOS")).toHaveLength(1);
    expect(texts.filter((text) => text === "TERCEIRA PARTE")).toHaveLength(1);
    expect(texts.indexOf("PRIMEIRA PARTE")).toBe(0);
    expect(bodyBlocks[0].type).toBe("heading1");
  });

  it("sem artigos identificados mantém o fluxo padrão (sem molduras)", () => {
    const { bodyBlocks, references } = structureArticleBasedBody(
      [
        block("heading1", "1 INTRODUÇÃO GERAL"),
        block("paragraph", "Texto corrido sem artigos."),
        block("heading1", "REFERÊNCIAS"),
        block("paragraph", "SILVA, M. Livro. Lavras: UFLA, 2024."),
      ],
      variantFields(),
    );

    expect(blockTexts(bodyBlocks)).not.toContain("PRIMEIRA PARTE");
    expect(blockTexts(bodyBlocks)).not.toContain("SEGUNDA PARTE – ARTIGOS");
    expect(blockTexts(bodyBlocks)).not.toContain("TERCEIRA PARTE");
    expect(references).toEqual(["SILVA, M. Livro. Lavras: UFLA, 2024."]);
  });

  it("não trata \"ARTIGOS\" (plural, título de parte) nem frases do corpo como artigo", () => {
    const { bodyBlocks } = structureArticleBasedBody(
      [
        block("heading1", "1 INTRODUÇÃO GERAL"),
        block("paragraph", "SEGUNDA PARTE – ARTIGOS"),
        block("paragraph", "Artigo 1 apresenta a categoria neste capítulo de forma introdutória."),
        block("paragraph", "O segundo artigo discute o problema."),
      ],
      variantFields(),
    );

    const texts = blockTexts(bodyBlocks);
    expect(texts).not.toContain("ARTIGO 1");
    expect(bodyBlocks.some((item) => item.type === "heading1" && item.text === "SEGUNDA PARTE – ARTIGOS")).toBe(true);
    expect(texts).not.toContain("TERCEIRA PARTE");
  });

  it("gera o DOCX com as molduras como títulos (ufla_titulo_primario) e as listas dos artigos no lugar", async () => {
    const blob = await generateDocxBlob({ fields: variantFields(), editorText: EDITOR_TEXT });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const paragraphs = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
    const texts = paragraphs.map((item) => [...item.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(""));

    for (const part of ["PRIMEIRA PARTE", "SEGUNDA PARTE – ARTIGOS", "TERCEIRA PARTE"]) {
      const index = texts.indexOf(part);
      expect(index, `moldura "${part}" ausente no DOCX`).toBeGreaterThan(0);
      expect(paragraphs[index]).toContain('w:val="ufla_titulo_primario"');
    }

    // Ordem: PRIMEIRA < SEGUNDA < ARTIGO 1 < ARTIGO 2 < TERCEIRA.
    const positions = [
      texts.indexOf("PRIMEIRA PARTE"),
      texts.indexOf("SEGUNDA PARTE – ARTIGOS"),
      texts.indexOf("ARTIGO 1"),
      texts.indexOf("ARTIGO 2"),
      texts.indexOf("TERCEIRA PARTE"),
    ];
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(texts.filter((text) => text === "ARTIGO 1")).toHaveLength(1);
    expect(paragraphs[texts.indexOf("ARTIGO 1")]).toContain('w:val="ufla_titulo_primario"');

    // A lista do artigo 1 permanece ANTES do artigo 2 e usa o estilo de referência.
    const refIndex = texts.indexOf("SILVA, M. Artigo um. Lavras: UFLA, 2024.");
    expect(refIndex).toBeGreaterThan(texts.indexOf("ARTIGO 1"));
    expect(refIndex).toBeLessThan(texts.indexOf("ARTIGO 2"));
    expect(paragraphs[refIndex]).toContain('w:val="ufla_referencia"');

    // Nenhuma linha de moldura vira entrada de referência (bug do round-trip anterior).
    for (const part of ["PRIMEIRA PARTE", "SEGUNDA PARTE – ARTIGOS", "TERCEIRA PARTE", "ARTIGO 2"]) {
      const index = texts.indexOf(part);
      expect(paragraphs[index]).not.toContain('w:val="ufla_referencia"');
    }
  });

  it("mantém o comportamento da dissertação padrão (sem variante): nenhuma moldura automática", async () => {
    const blob = await generateDocxBlob({
      fields: variantFields({ articleBasedFormat: false }),
      editorText: EDITOR_TEXT,
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const paragraphs = xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
    const texts = paragraphs.map((item) => [...item.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join(""));
    // PRIMEIRA PARTE só existe na variante; a linha "SEGUNDA PARTE – ARTIGOS" do
    // editor continua sendo conteúdo do usuário (parágrafo comum, sem moldura).
    expect(texts).not.toContain("PRIMEIRA PARTE");
    const segundaIndex = texts.indexOf("SEGUNDA PARTE – ARTIGOS");
    expect(segundaIndex).toBeGreaterThan(0);
    expect(paragraphs[segundaIndex]).not.toContain('w:val="ufla_titulo_primario"');
  });
});

describe("palavras-chave e keywords no DOCX (Manual UFLA 3.1.2.1.8/3.1.2.1.9)", () => {
  async function keywordsParagraph(text: string): Promise<string> {
    const blob = await generateDocxBlob({
      fields: variantFields({ articleBasedFormat: false }),
      editorText: "# 1 INTRODUÇÃO\nTexto.",
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const paragraph = (xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? []).find((item) => item.includes(text));
    expect(paragraph, `parágrafo "${text}" ausente`).toBeTruthy();
    return paragraph ?? "";
  }

  it("renderiza Palavras-chave: com espaçamento simples, sem recuo, justificado e termos separados por '; '", async () => {
    const xml = await keywordsParagraph("Palavras-chave:");
    expect(xml).toContain("cafe; qualidade."); // "cafe ; qualidade" normalizado
    expect(xml).toMatch(/<w:b\b/); // rótulo em negrito
    expect(xml).toContain('w:line="240"'); // espaçamento simples (igual ao resumo)
    expect(xml).toContain('w:val="both"'); // justificado
    expect(xml).not.toMatch(/w:firstLine="(?!0")\d+"/); // sem recuo de primeira linha
  });

  it("renderiza Keywords: com o mesmo tratamento (negrito, simples, sem recuo)", async () => {
    const xml = await keywordsParagraph("Keywords:");
    expect(xml).toContain("coffee; quality.");
    expect(xml).toMatch(/<w:b\b/);
    expect(xml).toContain('w:line="240"');
    expect(xml).not.toMatch(/w:firstLine="(?!0")\d+"/);
  });

  it("aplica o mesmo formato às linhas de palavras-chave digitadas NO CORPO (artigos)", async () => {
    // Linhas de resumo de cada artigo da dissertação por artigos: antes viravam
    // parágrafo de corpo comum (recuo 709 / espaçamento 360).
    const blob = await generateDocxBlob({
      fields: variantFields(),
      editorText: [
        "# 1 INTRODUÇÃO GERAL",
        "Texto introdutório.",
        "ARTIGO 1",
        "# RESUMO",
        "Resumo do primeiro artigo.",
        "Palavras-chave: ensino de ciências ; experimentação escolar ; história da ciência",
        "# REFERÊNCIAS",
        "SILVA, M. Artigo um. Lavras: UFLA, 2024.",
        "TERCEIRA PARTE",
        "# 2 CONSIDERAÇÕES FINAIS",
        "Considerações finais.",
      ].join("\n"),
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const paragraph = (xml.match(/<w:p\b[\s\S]*?<\/w:p>/g) ?? []).find((item) =>
      item.includes("ensino de ciências"),
    );
    expect(paragraph, "linha de palavras-chave do artigo ausente").toBeTruthy();
    // O rótulo vem em run próprio (negrito) e o valor normalizado no run seguinte.
    expect(paragraph).toContain("Palavras-chave: </w:t>");
    expect(paragraph).toContain("ensino de ciências; experimentação escolar; história da ciência.");
    expect(paragraph).toMatch(/<w:b\b/);
    expect(paragraph).toContain('w:line="240"');
    expect(paragraph).toContain('w:val="both"');
    expect(paragraph).not.toMatch(/w:firstLine="(?!0")\d+"/);
  });
});
