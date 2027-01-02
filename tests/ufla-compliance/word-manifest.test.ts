import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  auditOverallStatus,
  blankWordManifest,
  buildRenderedAnalysisWordFields,
  canReuseWordManifest,
  findMissingAuditInputs,
  isWordRendered,
  missingAuditInputsMessage,
  readWordManifest,
  renderedLayoutGateStatus,
} from "../../scripts/ufla-compliance/word-manifest";

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function tempFile(name: string, content: string): string {
  const dir = mkdtempSync(join(tmpdir(), "word-manifest-"));
  tempDirs.push(dir);
  const path = join(dir, name);
  writeFileSync(path, content, "utf8");
  return path;
}

describe("word-manifest: leitura tolerante e estado de renderização", () => {
  it("retorna null para manifest ausente", () => {
    const dir = mkdtempSync(join(tmpdir(), "word-manifest-"));
    tempDirs.push(dir);
    expect(readWordManifest(join(dir, "word-manifest.json"))).toBeNull();
  });

  it("retorna null para manifest inválido (JSON quebrado ou sem approved booleano)", () => {
    expect(readWordManifest(tempFile("broken.json", "{ nao-json"))).toBeNull();
    expect(readWordManifest(tempFile("sem-approved.json", JSON.stringify({ pagesAfterToc: 10 })))).toBeNull();
  });

  it("só reutiliza manifest aprovado, renderizado, do DOCX atual e com PDF existente", () => {
    const pdfPath = tempFile("document.pdf", "%PDF-1.4");
    const manifest = { ...blankWordManifest("teste"), approved: true, pagesAfterToc: 10, docxSha256: "ABC123" };
    expect(canReuseWordManifest(manifest, "abc123", pdfPath)).toBe(true);
    expect(canReuseWordManifest(manifest, "OUTRO", pdfPath)).toBe(false);
    expect(canReuseWordManifest({ ...manifest, docxSha256: undefined }, "ABC123", pdfPath)).toBe(false);
    expect(canReuseWordManifest(manifest, "ABC123", join(tmpdir(), "pdf-ausente-word-manifest.pdf"))).toBe(false);
  });

  it("rejeita manifest obsoleto/sem pagesAfterToc como cache", () => {
    const pdfPath = tempFile("document.pdf", "%PDF-1.4");
    const semPaginas = { ...blankWordManifest("teste"), approved: true, pagesAfterToc: null, docxSha256: "ABC123" };
    const naoAprovado = { ...semPaginas, approved: false, pagesAfterToc: 10 };
    expect(isWordRendered(semPaginas)).toBe(false);
    expect(canReuseWordManifest(semPaginas, "ABC123", pdfPath)).toBe(false);
    expect(canReuseWordManifest(naoAprovado, "ABC123", pdfPath)).toBe(false);
  });

  it("detecta insumos obrigatórios ausentes com mensagem clara", () => {
    const missing = findMissingAuditInputs([
      { label: "docx", path: join(tmpdir(), "nao-existe-word-manifest.docx") },
    ]);
    expect(missing).toHaveLength(1);
    expect(missingAuditInputsMessage(missing)).toContain("Insumos obrigatórios ausentes");
    expect(missingAuditInputsMessage(missing)).toContain("nao-existe-word-manifest.docx");
    expect(isWordRendered(blankWordManifest("ausente"))).toBe(false);
  });

  it("saída sem renderização tem status not-rendered, gate falho e overall failed", () => {
    const fields = buildRenderedAnalysisWordFields(blankWordManifest("manifest ausente"), false);
    const renderedLayoutGate = renderedLayoutGateStatus(false, []);
    const overall = auditOverallStatus({
      testPassed: true,
      wordRendered: false,
      fullCompliancePassed: false,
      renderedLayoutPassed: renderedLayoutGate === "passed",
      formatsCrossPassed: true,
      perTypePhysicalPassed: true,
      previewDiffPassed: true,
      previewPdfReferencePassed: true,
      coverageDocxPdfPassed: true,
      tocPageConsistencyPassed: true,
      footnotePhysicalPassed: true,
    });

    const renderedAnalysis = { ...fields, renderedLayoutGate, overall };
    expect(renderedAnalysis.status).toBe("not-rendered");
    expect(renderedAnalysis.wordValidationResult).toBe("WORD_RENDER_NOT_EXECUTED");
    expect(renderedAnalysis.wordValidationResult).not.toBe("WORD_OPEN_AND_EXPORT_VALIDATION_PASSED");
    expect(renderedAnalysis.renderedLayoutGate).toBe("failed");
    expect(renderedAnalysis.overall).toBe("failed");
    expect(renderedAnalysis.pagesBeforeFields).toBeNull();
    expect(renderedAnalysis.pagesAfterFields).toBeNull();
    expect(renderedAnalysis.pagesAfterToc).toBeNull();
  });
});
