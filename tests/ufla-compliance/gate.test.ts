import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import JSZip from "jszip";
import { runExpandedComplianceGate, runFullComplianceGate } from "@scripts/ufla-compliance/gate";
import { generateDocxBlob } from "../../src/export-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";

describe("runExpandedComplianceGate", () => {
  it("sem PDF/DOCX não aprova checks técnicos nem conformidade plena", async () => {
    const result = await runExpandedComplianceGate("missing.docx");
    expect(result).toBeDefined();
    expect(result.technical).toBeDefined();
    expect(result.technical.pdfPhysical).toBe(false);
    expect(result.technical.coverLayout).toBe(false);
    expect(result.technical.footers).toBe(false);
    expect(result.compliant).toBe(false);
    expect(result.gaps.some((g) => g.section === "físico PDF")).toBe(true);

    const full = await runFullComplianceGate("missing.docx");
    expect(full.passed).toBe(false);
    expect(full.results.find((r) => r.name === "Físico PDF")?.passed).toBe(false);
    expect(full.gaps.some((g) => g.includes("PDF não fornecido"))).toBe(true);
  });

  it("UFLA-044 valida notas reais e reprova footnotes.xml ausente", async () => {
    const blob = await generateDocxBlob({
      fields: {
        ...emptyAcademicFields(),
        workType: "monografia" as const,
        author: "MARIA SILVA",
        title: "Titulo",
        course: "Curso",
        location: "Lavras - MG",
        year: "2026",
        resumo: "Resumo.",
        palavrasChave: "teste",
        referencias: "SILVA, M. Obra. Lavras: UFLA, 2024.",
      },
      editorText: "# 1 INTRODUCAO\nTexto com nota.[^1]\n\n[^1]: Nota de rodapé preservada.\n",
    });
    const dir = mkdtempSync(join(tmpdir(), "ufla-gate-footer-"));
    const path = join(dir, "doc.docx");
    writeFileSync(path, Buffer.from(await blob.arrayBuffer()));

    const valid = await runExpandedComplianceGate(path, undefined, "monografia");
    expect(valid.technical.footers).toBe(true);
    expect(valid.gaps.filter((g) => g.section === "rodapés")).toEqual([]);

    const zip = await JSZip.loadAsync(readFileSync(path));
    zip.remove("word/footnotes.xml");
    writeFileSync(path, Buffer.from(await zip.generateAsync({ type: "nodebuffer" })));
    const broken = await runExpandedComplianceGate(path, undefined, "monografia");
    expect(broken.technical.footers).toBe(false);
    expect(broken.gaps.some((g) => g.section === "rodapés" && g.description.includes("footnotes.xml"))).toBe(true);
  });
});
