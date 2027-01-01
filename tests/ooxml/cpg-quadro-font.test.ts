/**
 * Test: Quadro 1 caption must use Helvetica in CPG, not Times New Roman.
 */
import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";

async function getDocumentXml(input: Record<string, any>, editorText: string): Promise<string> {
  const { importedImages, importedTables, ...fields } = input;
  const blob = await generateCpgDocxBlob({ fields: fields as any, editorText, importedImages, importedTables });
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}

describe("Quadro caption uses Helvetica in CPG", () => {
  it("Quadro 1 caption paragraph uses Helvetica, not Times New Roman", async () => {
    const editorText = "Quadro 1: Sintese\nA | B | C\n1 | 2 | 3\n4 | 5 | 6\nFonte: Teste.";
    const xml = await getDocumentXml(
      { ...emptyAcademicFields(), workType: "resumo_expandido_cpg" as const, title: "Teste", author: "Autor" },
      editorText,
    );

    const quadroIdx = xml.indexOf("Quadro 1");
    expect(quadroIdx).toBeGreaterThanOrEqual(0);

    const paraStart = xml.lastIndexOf("<w:p>", quadroIdx);
    const paraEnd = xml.indexOf("</w:p>", quadroIdx);
    const quadroPara = xml.slice(paraStart, paraEnd);

    // Must use Helvetica (CPG captionFontFamily), NOT Times New Roman
    expect(quadroPara).toContain("Helvetica");
    expect(quadroPara).not.toContain("Times New Roman");
  });
});
