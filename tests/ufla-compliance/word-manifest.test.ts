import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  blankWordManifest,
  buildRenderedAnalysisWordFields,
  canReuseWordManifest,
  findMissingAuditInputs,
  isWordRendered,
  missingAuditInputsMessage,
  readWordManifest,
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

  it("só reaproveita manifest aprovado quando docxSha256 corresponde", () => {
    const manifest = { ...blankWordManifest("teste"), approved: true, pagesAfterToc: 10, docxSha256: "ABC123" };
    expect(canReuseWordManifest(manifest, "abc123")).toBe(true);
    expect(canReuseWordManifest(manifest, "OUTRO")).toBe(false);
    expect(canReuseWordManifest({ ...manifest, docxSha256: undefined }, "ABC123")).toBe(false);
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

  it("rendered-analysis.json sem renderização não declara status rendered nem validação aprovada", () => {
    const fields = buildRenderedAnalysisWordFields(blankWordManifest("manifest ausente"), false);
    expect(fields.status).toBe("not-rendered");
    expect(fields.wordValidationResult).toBe("WORD_RENDER_NOT_EXECUTED");
    expect(fields.wordValidationResult).not.toBe("WORD_OPEN_AND_EXPORT_VALIDATION_PASSED");
    expect(fields.pagesBeforeFields).toBeNull();
    expect(fields.pagesAfterFields).toBeNull();
    expect(fields.pagesAfterToc).toBeNull();
  });
});
