import { describe, it, expect } from "vitest";
import { evaluateOoxmlGate, runOoxmlChecks, type DocxParts } from "../../scripts/ufla-compliance/ooxml-checks";

const errorIssue = {
  code: "page-a4",
  message: "A4 ausente.",
  severity: "error" as const,
  rule: "Manual UFLA 4.1",
  item: "seção 1",
  action: undefined,
};

const warningIssue = {
  code: "table-header-missing",
  message: "Tabela 1 sem w:tblHeader.",
  severity: "warning" as const,
  rule: "NBR 17225",
  item: "tabela 1",
  action: undefined,
};

describe("B6 — ooxmlGate computado (evaluateOoxmlGate)", () => {
  it("falha quando o Word abriu com reparo (openedByRepair=true) mesmo sem achados", () => {
    const r = evaluateOoxmlGate([], true);
    expect(r.status).toBe("failed");
    expect(r.errors).toEqual([]);
  });

  it("falha quando há achado estrutural (severity error)", () => {
    const r = evaluateOoxmlGate([errorIssue], false);
    expect(r.status).toBe("failed");
    expect(r.errors.map((e) => e.code)).toContain("page-a4");
  });

  it("passa com apenas achados não-estruturais (warnings)", () => {
    const r = evaluateOoxmlGate([warningIssue], false);
    expect(r.status).toBe("passed");
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => w.code)).toContain("table-header-missing");
  });

  it("passa sem achados e sem reparo", () => {
    const r = evaluateOoxmlGate([], false);
    expect(r.status).toBe("passed");
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("separa errors de warnings na saída", () => {
    const r = evaluateOoxmlGate([errorIssue, warningIssue], false);
    expect(r.status).toBe("failed");
    expect(r.errors).toHaveLength(1);
    expect(r.warnings).toHaveLength(1);
  });
});

function makeParts(documentXml: string, overrides: Partial<DocxParts> = {}): DocxParts {
  return {
    names: ["word/document.xml", "word/styles.xml", "word/settings.xml"],
    documentXml,
    stylesXml:
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman"/></w:rPr></w:rPrDefault></w:styles>',
    settingsXml: '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields/></w:settings>',
    numberingXml: "",
    headerXmls: {},
    footerXmls: {},
    relsXml: "",
    coreXml: "",
    ...overrides,
  };
}

function doc(body: string): string {
  return `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><w:body>${body}</w:body></w:document>`;
}

const P = (props: string, text: string, runProps = '<w:rFonts w:ascii="Times New Roman"/><w:sz w:val="24"/>') =>
  `<w:p><w:pPr>${props}</w:pPr><w:r><w:rPr>${runProps}</w:rPr><w:t>${text}</w:t></w:r></w:p>`;

describe("M-04 — checagens OOXML por ocorrência real", () => {
  it("reprova parágrafo de corpo fora de 1,5/justificado/recuo mesmo com outro conforme", () => {
    const documentXml = doc(
      P('<w:pStyle w:val="ufla_titulo_primario"/>', "1 INTRODUCAO") +
        P('<w:spacing w:line="360"/><w:ind w:firstLine="709"/><w:jc w:val="both"/>', "Paragrafo correto do corpo.") +
        P('<w:spacing w:line="240"/><w:ind w:firstLine="0"/><w:jc w:val="left"/>', "Paragrafo errado do corpo."),
    );
    const issues = runOoxmlChecks(makeParts(documentXml), { requireLongQuote: false });
    const spacing = issues.find((i) => i.code === "body-spacing-1-5");
    const justify = issues.find((i) => i.code === "body-justified");
    const indent = issues.find((i) => i.code === "body-first-line-indent");
    expect(spacing?.severity).toBe("error");
    expect(spacing?.message).toContain("1/2");
    expect(justify?.severity).toBe("error");
    expect(justify?.message).toContain("1/2");
    expect(indent?.severity).toBe("error");
    expect(indent?.message).toContain("1/2");
  });

  it("reprova fonte divergente em run de texto (font-times) e ausência de settings.xml", () => {
    const badFont = P(
      '<w:spacing w:line="360"/><w:ind w:firstLine="709"/><w:jc w:val="both"/>',
      "Texto com fonte errada.",
      '<w:rFonts w:ascii="Arial"/><w:sz w:val="24"/>',
    );
    const docXml = doc(P('<w:pStyle w:val="ufla_titulo_primario"/>', "1 INTRODUCAO") + badFont);
    const issues = runOoxmlChecks(makeParts(docXml, { settingsXml: "" }), { requireLongQuote: false });
    expect(issues.find((i) => i.code === "font-times")?.severity).toBe("error");
    expect(issues.find((i) => i.code === "settings-missing")?.severity).toBe("error");
  });

  it("exige uma ocorrência de Fonte: por tabela/legenda e não rebaixa toc-style", () => {
    const body =
      P('<w:spacing w:line="360"/><w:ind w:firstLine="709"/><w:jc w:val="both"/>', "Tabela 1 - A") +
      "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>A</w:t></w:r></w:p></w:tc></w:tr></w:tbl>" +
      P('<w:spacing w:line="240"/><w:jc w:val="left"/>', "Fonte: A") +
      P('<w:spacing w:line="360"/><w:ind w:firstLine="709"/><w:jc w:val="both"/>', "Tabela 2 - B") +
      "<w:tbl><w:tr><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>" +
      P('<w:r><w:instrText> TOC \\o "1-3" \\h </w:instrText></w:r>', "");
    const issues = runOoxmlChecks(makeParts(doc(body)), { requireLongQuote: false });
    const source = issues.find((i) => i.code === "table-source");
    expect(source?.severity).toBe("error");
    expect(source?.message).toContain("1/2");
    expect(issues.find((i) => i.code === "toc-style")?.severity).toBe("error");
  });
});
