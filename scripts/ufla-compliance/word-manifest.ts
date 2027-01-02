import { existsSync, readFileSync } from "node:fs";
import type { RenderedManifest } from "./types.js";

export type WordManifest = RenderedManifest & {
  docxSha256?: string;
};

export interface AuditInput {
  label: string;
  path: string;
}

export interface RenderedAnalysisWordFields {
  status: "rendered" | "not-rendered";
  renderer: string;
  method: string;
  wordValidationResult: "WORD_OPEN_AND_EXPORT_VALIDATION_PASSED" | "WORD_RENDER_NOT_EXECUTED";
  pagesBeforeFields: number | null;
  pagesAfterFields: number | null;
  pagesAfterToc: number | null;
}

/** Manifest neutro em memória. Nunca é gravado em disco como fallback. */
export function blankWordManifest(
  reason: string,
  code = "WORD_MANIFEST_MISSING",
  exitCode = 1,
): WordManifest {
  return {
    approved: false,
    openedByRepair: false,
    openedReadOnly: false,
    pagesBeforeFields: null,
    pagesAfterFields: null,
    pagesAfterToc: null,
    pdfExported: false,
    pdfSizeBytes: null,
    wordVersion: null,
    warnings: [],
    failures: [{ code, message: reason }],
    exitCode,
  };
}

/** Leitura tolerante: ausente, ilegível, JSON inválido ou sem `approved` booleano retorna null. */
export function readWordManifest(path: string): WordManifest | null {
  if (!existsSync(path)) return null;
  try {
    const raw = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      typeof (parsed as { approved?: unknown }).approved !== "boolean"
    ) {
      return null;
    }
    return parsed as WordManifest;
  } catch {
    return null;
  }
}

/** Só reaproveita manifest aprovado, renderizado, do DOCX atual e com PDF existente. */
export function canReuseWordManifest(
  manifest: WordManifest | null,
  docxSha256: string,
  pdfPath: string,
): boolean {
  if (!manifest || !isWordRendered(manifest) || !docxSha256) return false;
  if (typeof manifest.docxSha256 !== "string" || !manifest.docxSha256) return false;
  if (manifest.docxSha256.toUpperCase() !== docxSha256.toUpperCase()) return false;
  return Boolean(pdfPath) && existsSync(pdfPath);
}

export function isWordRendered(manifest: WordManifest | null): boolean {
  return manifest !== null && manifest.approved === true && manifest.pagesAfterToc != null;
}

export function findMissingAuditInputs(inputs: readonly AuditInput[]): AuditInput[] {
  return inputs.filter((input) => !existsSync(input.path));
}

export function missingAuditInputsMessage(missing: readonly AuditInput[]): string {
  const list = missing.map((input) => `${input.label}: ${input.path}`).join("; ");
  return (
    `Insumos obrigatórios ausentes para a auditoria UFLA: ${list}. ` +
    "Gere ou restaure esses artefatos antes de rodar a auditoria; o script não grava manifest fallback em disco."
  );
}

export function assertAuditInputs(inputs: readonly AuditInput[]): void {
  const missing = findMissingAuditInputs(inputs);
  if (missing.length > 0) throw new Error(missingAuditInputsMessage(missing));
}

export function renderedLayoutGateStatus(
  wordRendered: boolean,
  coverageGaps: readonly string[],
): "passed" | "failed" {
  return !wordRendered || coverageGaps.length > 0 ? "failed" : "passed";
}

export interface AuditOverallInput {
  testPassed: boolean;
  wordRendered: boolean;
  fullCompliancePassed: boolean;
  renderedLayoutPassed: boolean;
  formatsCrossPassed: boolean;
  perTypePhysicalPassed: boolean;
  previewDiffPassed: boolean;
  previewPdfReferencePassed: boolean;
  coverageDocxPdfPassed: boolean;
  tocPageConsistencyPassed: boolean;
  footnotePhysicalPassed: boolean;
}

export function auditOverallStatus(input: AuditOverallInput): "passed" | "failed" {
  return input.testPassed &&
    input.wordRendered &&
    input.fullCompliancePassed &&
    input.renderedLayoutPassed &&
    input.formatsCrossPassed &&
    input.perTypePhysicalPassed &&
    input.previewDiffPassed &&
    input.previewPdfReferencePassed &&
    input.coverageDocxPdfPassed &&
    input.tocPageConsistencyPassed &&
    input.footnotePhysicalPassed
    ? "passed"
    : "failed";
}

/** Campos de rendered-analysis.json derivados do estado único de renderização Word. */
export function buildRenderedAnalysisWordFields(
  manifest: WordManifest | null,
  wordRendered: boolean,
): RenderedAnalysisWordFields {
  if (wordRendered && manifest?.approved === true) {
    return {
      status: "rendered",
      renderer: "Word COM (validate-word.ps1) — WINWORD.EXE 16.0",
      method:
        "Word COM (validate-word.ps1) com -UpdateFields -UpdateToc; PDF exportado por Word; análise física via pdfjs-dist",
      wordValidationResult: "WORD_OPEN_AND_EXPORT_VALIDATION_PASSED",
      pagesBeforeFields: manifest.pagesBeforeFields,
      pagesAfterFields: manifest.pagesAfterFields,
      pagesAfterToc: manifest.pagesAfterToc,
    };
  }
  return {
    status: "not-rendered",
    renderer: "Word COM (validate-word.ps1) — não executado",
    method: "Renderização Word COM não aprovada nesta rodada; nenhum PDF/manifest validado pelo Word",
    wordValidationResult: "WORD_RENDER_NOT_EXECUTED",
    pagesBeforeFields: null,
    pagesAfterFields: null,
    pagesAfterToc: null,
  };
}
