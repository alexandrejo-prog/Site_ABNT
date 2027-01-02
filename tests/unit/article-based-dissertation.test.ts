import { describe, expect, it } from "vitest";
import { AcademicFields, emptyAcademicFields } from "../../src/ufla-rules";
import { validateWork } from "../../src/validators";

function dissertationFields(overrides: Partial<AcademicFields> = {}): AcademicFields {
  return {
    ...emptyAcademicFields(),
    workType: "dissertacao",
    author: "Maria Silva",
    title: "Título da dissertação por artigos",
    program: "ECA",
    advisor: "Prof. Dr. João Souza",
    resumo: "Resumo do trabalho. Objetivo, método, resultados e conclusão em um único parágrafo.",
    palavrasChave: "café; qualidade; artigo",
    abstractText: "Abstract of the work. Objective, method, results and conclusion in a single paragraph.",
    keywords: "coffee; quality; article",
    referencias: "SILVA, M. Qualidade do café. Lavras: UFLA, 2024.",
    fichaCatalografica: "S586m SILVA, Maria. Título. 2026.",
    ...overrides,
  };
}

const DUAS_ARTIGOS_COM_REFERENCIAS = [
  "# 1 INTRODUÇÃO",
  "Contexto geral da pesquisa realizada no formato por artigos.",
  "",
  "# ARTIGO 1 – Café e qualidade",
  "Texto do primeiro artigo com citação no corpo (SILVA, 2024, p. 15).",
  "",
  "# REFERÊNCIAS",
  "SILVA, M. Café. Lavras: UFLA, 2024.",
  "",
  "# ARTIGO 2 – Qualidade e método",
  "Texto do segundo artigo.",
  "",
  "# REFERÊNCIAS",
  "SOARES, J. A. Método. Lavras: UFLA, 2023.",
].join("\n");

const DUAS_ARTIGOS_UMA_SEM_REFERENCIAS = [
  "# 1 INTRODUÇÃO",
  "Contexto geral da pesquisa.",
  "",
  "# ARTIGO 1 – Café e qualidade",
  "Texto do primeiro artigo.",
  "",
  "# ARTIGO 2 – Qualidade e método",
  "Texto do segundo artigo.",
  "",
  "# REFERÊNCIAS",
  "SOARES, J. A. Método. Lavras: UFLA, 2023.",
].join("\n");

describe("variante dissertação por artigos (Manual UFLA, pág. 26 e 91)", () => {
  it("estrutura completa: dois artigos com lista própria de Referências não gera avisos da variante", () => {
    const issues = validateWork(dissertationFields({ articleBasedFormat: true }), DUAS_ARTIGOS_COM_REFERENCIAS);
    expect(issues.find((issue) => issue.code === "article-based-articles-missing")).toBeUndefined();
    expect(issues.find((issue) => issue.code === "article-based-references-missing")).toBeUndefined();
  });

  it("artigo sem lista própria de Referências gera aviso (não erro) apontando o artigo", () => {
    const issues = validateWork(dissertationFields({ articleBasedFormat: true }), DUAS_ARTIGOS_UMA_SEM_REFERENCIAS);
    const warning = issues.find((issue) => issue.code === "article-based-references-missing");
    expect(warning).toBeDefined();
    expect(warning?.severity).toBe("warning");
    expect(warning?.message).toContain("Artigo 1");
    expect(warning?.message).not.toContain("Artigo 2");
    expect(warning?.action).toContain("periódico");
  });

  it("descoberta de corpo sem cabeçalhos de artigo gera aviso orientando a estrutura em partes", () => {
    const issues = validateWork(
      dissertationFields({ articleBasedFormat: true }),
      "Texto corrido da dissertação sem artigos identificados por cabeçalho.",
    );
    const warning = issues.find((issue) => issue.code === "article-based-articles-missing");
    expect(warning).toBeDefined();
    expect(warning?.severity).toBe("warning");
    expect(warning?.why).toContain("SEGUNDA PARTE");
  });

  it("não emite avisos da variante quando a dissertação está no formato padrão (texto integral)", () => {
    const issues = validateWork(dissertationFields({ articleBasedFormat: false }), DUAS_ARTIGOS_UMA_SEM_REFERENCIAS);
    expect(issues.find((issue) => issue.code.startsWith("article-based-"))).toBeUndefined();
  });

  it("não aplica avisos da variante a outros tipos com o campo ligado (ex.: tese)", () => {
    const issues = validateWork(
      dissertationFields({ workType: "tese", articleBasedFormat: true }),
      DUAS_ARTIGOS_UMA_SEM_REFERENCIAS,
    );
    expect(issues.find((issue) => issue.code.startsWith("article-based-"))).toBeUndefined();
  });

  it("suprime o falso positivo 'content-after-references' (lista própria de cada artigo é esperada)", () => {
    const variantIssues = validateWork(dissertationFields({ articleBasedFormat: true }), DUAS_ARTIGOS_COM_REFERENCIAS);
    expect(variantIssues.find((issue) => issue.code === "document-structure-content-after-references")).toBeUndefined();

    const standardIssues = validateWork(dissertationFields({ articleBasedFormat: false }), DUAS_ARTIGOS_COM_REFERENCIAS);
    expect(standardIssues.find((issue) => issue.code === "document-structure-content-after-references")).toBeDefined();
  });

  it("frase do corpo começando com 'Artigo' não divide blocos de artigo", () => {
    const editorText = [
      "# ARTIGO 1 – Café",
      "Texto do artigo.",
      "",
      "# REFERÊNCIAS",
      "SILVA, M. Café. Lavras: UFLA, 2024.",
      "",
      "Artigo 2 apresenta resultados complementares na discussão do efeito do café.",
      "",
      "Artigo 3 discute limitações do estudo.",
    ].join("\n");
    const issues = validateWork(dissertationFields({ articleBasedFormat: true }), editorText);
    expect(issues.find((issue) => issue.code === "article-based-references-missing")).toBeUndefined();
  });
});
