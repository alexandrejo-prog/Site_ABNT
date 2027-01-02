import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { RenderedManifest } from "./types";
import { blankWordManifest } from "./word-manifest.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const VALIDATE_WORD = join(REPO_ROOT, "scripts", "acceptance", "validate-word.ps1");
const WINWORD = "C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE";

export function wordAvailable(): boolean {
  return existsSync(WINWORD) || existsSync("C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE");
}

export interface RenderResult {
  manifest: RenderedManifest;
  pdfPath: string;
  ok: boolean;
  error?: string;
}

export interface RenderWithWordOptions {
  pdfFileName?: string;
  manifestFileName?: string;
}

export function renderWithWord(
  docxPath: string,
  workDir: string,
  timeoutSeconds = 240,
  options: RenderWithWordOptions = {},
): RenderResult {
  const absDocx = resolve(docxPath);
  if (!existsSync(absDocx)) {
    const error = `DOCX não encontrado: ${absDocx}`;
    return { manifest: blankWordManifest(error), pdfPath: "", ok: false, error };
  }
  mkdirSync(workDir, { recursive: true });
  const pdfOut = join(workDir, options.pdfFileName ?? "document.pdf");
  const manifestOut = join(workDir, options.manifestFileName ?? "word-manifest.json");
  // Nunca aceitar manifest de uma execução anterior como resultado desta.
  rmSync(manifestOut, { force: true });

  const script = join(REPO_ROOT, "scripts", "acceptance", "validate-word.ps1");
  const args = [
    "-NoProfile",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    script,
    "-DocxPath",
    absDocx,
    "-PdfOutput",
    pdfOut,
    "-ManifestOutput",
    manifestOut,
    "-UpdateFields",
    "-UpdateToc",
    "-TimeoutSeconds",
    String(timeoutSeconds),
  ];

  const res = spawnSync("powershell.exe", args, { encoding: "utf8", timeout: (timeoutSeconds + 60) * 1000, cwd: REPO_ROOT });
  let manifest: RenderedManifest | null = null;
  if (res.status === 0 && existsSync(manifestOut)) {
    try {
      // PowerShell Set-Content -Encoding UTF8 grava BOM; remover antes do JSON.parse.
      const raw = readFileSync(manifestOut, "utf8").replace(/^\uFEFF/, "");
      manifest = JSON.parse(raw) as RenderedManifest;
    } catch {
      manifest = null;
    }
  }
  const ok = res.status === 0 && manifest?.approved === true && manifest?.pagesAfterToc != null;
  const manifestFailure =
    res.status === 0 && manifest?.approved === false
      ? manifest.failures?.[0]?.message
      : undefined;
  const processFailure = res.error
    ? String(res.error).slice(0, 400)
    : res.stderr?.slice(0, 400) || `exit ${res.status}`;
  const failure = manifestFailure || processFailure;

  // Só persiste manifest aprovado (approved=true e pagesAfterToc presente).
  if (ok && manifest) {
    writeFileSync(manifestOut, JSON.stringify(manifest, null, 2) + "\n", "utf8");
  } else {
    rmSync(manifestOut, { force: true });
  }

  return {
    manifest:
      ok && manifest
        ? manifest
        : blankWordManifest(
            failure,
            res.status !== 0 ? "WORD_EXIT" : "WORD_MANIFEST_MISSING",
            res.status !== 0 ? (res.status ?? 1) : 1,
          ),
    pdfPath: pdfOut,
    ok,
    error: ok ? undefined : failure,
  };
}

export function validateWordScriptPath(): string {
  return VALIDATE_WORD;
}