/**
 * CPG BUG DETECTORS — 5 tests that FAIL if the bug is present, PASS if fixed.
 *
 * Each test generates a real DOCX via generateCpgDocxBlob, unpacks the ZIP,
 * reads word/document.xml, and asserts the specific OOXML property.
 */
import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";

const BASE_FIELDS = {
  ...emptyAcademicFields(),
  workType: "resumo_expandido_cpg" as const,
  author: "João Silva; Maria Santos; Pedro Oliveira; José Nascimento Junior4",
  title: "Teste de Bugs CPG",
  program: "¹ Programa de Pós-Graduação em Ciência da Computação\n² Departamento de Engenharia",
  course: "ccomp@teste.edu.br",
  abstractText: "This is an abstract test.",
  keywords: "test; cpg; ufla",
  resumo: "Este é um resumo de teste.",
  palavrasChave: "teste; cpg; ufla",
  referencias: "SILVA, J. Teste. Lavras: UFLA, 2024.",
};

async function getDocumentXml(input: Record<string, any>, editorText: string): Promise<string> {
  const { importedImages, importedTables, ...fields } = input;
  const blob = await generateCpgDocxBlob({ fields: fields as any, editorText, importedImages, importedTables });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}

// BUG 1: Caption should be ABOVE the image, not below.
describe("Bug 1: caption ABOVE image in CPG", () => {
  it("caption paragraph appears before the drawing in OOXML", async () => {
    const imageId = "img-test-1";
    const editorText = `Figura 1: Teste de legenda\n[[Imagem importada preservada: ${imageId}]]\nFonte: Fonte teste.`;

    // Minimal PNG buffer (1x1 pixel)
    const pngData = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 96, 96, 0, 0, 0, 2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ]);

    const importedImages = [
      {
        id: imageId,
        data: pngData,
        caption: "Figura 1: Teste de legenda",
        source: "Fonte: Fonte teste.",
        position: 0,
        status: "preserved" as const,
        width: 420,
        height: 260,
      },
    ];

    const xml = await getDocumentXml({ ...BASE_FIELDS, importedImages }, editorText);

    // Find positions of caption text and drawing
    const captionMatch = xml.indexOf("Figura 1");
    const drawingMatch = xml.indexOf("<w:drawing");

    expect(captionMatch).toBeGreaterThanOrEqual(0);
    expect(drawingMatch).toBeGreaterThanOrEqual(0);
    // Caption MUST appear BEFORE the drawing
    expect(captionMatch).toBeLessThan(drawingMatch);
  });
});

// BUG 5: Caption font should be Helvetica in CPG, not Times New Roman.
describe("Bug 5: CPG caption uses Helvetica", () => {
  it("caption paragraph uses Helvetica font family in CPG", async () => {
    const editorText = "Figura 1: Teste de fonte\nTexto qualquer.";
    const xml = await getDocumentXml(BASE_FIELDS, editorText);

    // Find the caption paragraph (contains "Figura 1")
    const captionIdx = xml.indexOf("Figura 1");
    expect(captionIdx).toBeGreaterThanOrEqual(0);

    // Extract the paragraph containing the caption
    const paraStart = xml.lastIndexOf("<w:p>", captionIdx);
    const paraEnd = xml.indexOf("</w:p>", captionIdx);
    const captionPara = xml.slice(paraStart, paraEnd);

    // Check that Helvetica (CPG caption font) is used, NOT Times New Roman
    expect(captionPara).toContain("Helvetica");
    expect(captionPara).not.toContain("Times New Roman");
  });
});

// BUG 3: Author footnote markers should be stripped (ASCII digits only).
describe("Bug 3: author footnote markers stripped in CPG", () => {
  it("author name does not contain stuck ASCII digits", async () => {
    const xml = await getDocumentXml(
      {
        ...BASE_FIELDS,
        author: "José Nascimento Junior4",
      },
      "Texto qualquer.",
    );

    // The author paragraph is centered and bold near the top
    // Check that "Junior4" does NOT appear in the document
    expect(xml).not.toContain("Junior4");
    // But "Nascimento Junior" (without the 4) should appear
    expect(xml).toContain("Nascimento Junior");
  });

  it("author name preserves unicode superscript markers (¹²³⁴) per CPG template", async () => {
    const xml = await getDocumentXml(
      {
        ...BASE_FIELDS,
        author: "Maria Santos²",
      },
      "Texto qualquer.",
    );

    // Unicode superscripts ¹²³⁴ should be PRESERVED per CPG template (P003-P005)
    expect(xml).toContain("Santos²");
  });
});

// BUG 2: Image paragraph should use CPG formatting (same spacing as body).
describe("Bug 2: image paragraph uses CPG formatting", () => {
  it("image paragraph uses CPG spacing (SINGLE_LINE = 240 twip)", async () => {
    const imageId = "img-test-2";
    const editorText = `Figura 1: Teste\n[[Imagem importada preservada: ${imageId}]]`;
    const pngData = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 31, 21, 196, 137, 0, 0, 0, 13, 73, 68, 65, 84, 120, 96, 96, 0, 0, 0, 2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
    ]);

    const importedImages = [
      {
        id: imageId,
        data: pngData,
        caption: "Figura 1: Teste",
        position: 0,
        status: "preserved" as const,
        width: 420,
        height: 260,
      },
    ];

    const xml = await getDocumentXml({ ...BASE_FIELDS, importedImages }, editorText);

    // Find the drawing paragraph
    const drawingIdx = xml.indexOf("<w:drawing");
    expect(drawingIdx).toBeGreaterThanOrEqual(0);

    const paraStart = xml.lastIndexOf("<w:p>", drawingIdx);
    const paraEnd = xml.indexOf("</w:p>", drawingIdx);
    const imgPara = xml.slice(paraStart, paraEnd);

    // CPG single line = 240 twip (not 120 from generic exporter)
    expect(imgPara).toContain('w:line="240"');
  });
});

describe("A-03: notas de rodapé no DOCX CPG", () => {
  it("gera FootnoteReferenceRun no corpo e nota real em word/footnotes.xml", async () => {
    const blob = await generateCpgDocxBlob({
      fields: BASE_FIELDS,
      editorText: "# 1 INTRODUCAO\nTexto com nota.[^1]\n\n[^1]: Nota do CPG — NBR 10520.\n",
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const documentXml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const footnotesXml = (await zip.file("word/footnotes.xml")?.async("string")) ?? "";

    expect(documentXml).toMatch(/<w:footnoteReference w:id="1"/);
    expect(documentXml).not.toContain("[^1]");
    expect(documentXml).not.toContain("Nota do CPG");
    expect(footnotesXml).toContain("Nota do CPG");
    expect(footnotesXml).toContain('w:sz w:val="22"');
  });

  it("emite aviso explícito para chamada sem definição e não deixa [^N] literal", async () => {
    const warnings: string[] = [];
    const blob = await generateCpgDocxBlob({
      fields: BASE_FIELDS,
      editorText: "# 1 INTRODUCAO\nTexto com nota.[^1]\n",
      onWarning: (message) => warnings.push(message),
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const documentXml = (await zip.file("word/document.xml")?.async("string")) ?? "";

    expect(warnings.some((message) => /sem definição/.test(message))).toBe(true);
    expect(documentXml).not.toContain("[^1]");
  });
});
