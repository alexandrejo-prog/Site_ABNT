/**
 * GATE PERMANENTE — o DOCX entregue em disco deve estar em sincronia com o
 * código gerador atual.
 *
 * Regenera o DOCX pelo MESMO caminho de produção (importDocumentFile →
 * generateCpgDocxBlob) e compara o digest determinístico do document.xml com
 * o do arquivo entregue. Se divergirem, o gate aponta o comando de regeneração
 * (auto-cura) e falha — bloqueando o build/teste até o arquivo ser atualizado.
 *
 * O digest usa o document.xml normalizado (IDs de bookmark e metadados são
 * gerados de forma determinística; timestamps não entram no document.xml).
 */
import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import JSZip from "jszip";
import { importDocumentFile } from "../../src/import-docx";
import { generateCpgDocxBlob } from "../../src/export-cpg-docx";
import { emptyAcademicFields } from "../../src/ufla-rules";
import { normalizeFieldsForSelectedModel } from "../../src/work-type-field-normalizer";

const ROOT = join(import.meta.dirname, "..", "..");
const TARGET = join(ROOT, "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx");
const ORIGINAL = join(ROOT, "A lavagem do ouro e a lavagem da memória.docx");

async function documentXmlOf(docx: string | Buffer): Promise<string> {
  const data = typeof docx === "string" ? readFileSync(docx) : docx;
  const zip = await JSZip.loadAsync(data);
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}

function digest(xml: string): string {
  return createHash("sha256").update(xml).digest("hex");
}

async function generateCurrent(): Promise<Buffer> {
  const buf = readFileSync(ORIGINAL);
  const file = new File([buf], "original.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  const imported = await importDocumentFile(file);
  // Espelha o fluxo real do app: a escolha do modelo CPG na UI passa por
  // updateWorkType → normalizeFieldsForSelectedModel (e-mails do campo course
  // viram "a; b; c"). Sem isso o gate compararia o disco com um fluxo que o
  // app não executa.
  const normalized = normalizeFieldsForSelectedModel({
    ...emptyAcademicFields(),
    ...imported.fields,
    workType: "resumo_expandido_cpg",
  });
  const blob = await generateCpgDocxBlob({
    fields: {
      ...normalized,
      title: normalized.title || "TITULO",
      course: normalized.course || "",
    },
    editorText: imported.editorText,
    importedImages: imported.importedImages,
    importedTables: imported.importedTables,
  });
  return Buffer.from(await blob.arrayBuffer());
}

function assertGateFixtures(): void {
  expect(
    existsSync(ORIGINAL),
    [
      `Fixture sintética original ausente: ${ORIGINAL}.`,
      "Ela não é versionada e deve ser gerada pelo script do repositório:",
      "npx vite-node scripts/generate-cpg-fixture.ts",
    ].join(" "),
  ).toBe(true);
  expect(
    existsSync(TARGET),
    [
      `DOCX alvo ausente: ${TARGET}.`,
      "Gere-o a partir da fixture original com:",
      "npx vite-node scripts/ufla-compliance/regen-target-docx.mjs \"resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx\"",
    ].join(" "),
  ).toBe(true);
}

describe("GATE: DOCX entregue em disco sincronizado com o código (auto-cura documentada)", () => {
  it("document.xml do arquivo entregue == document.xml gerado pelo código atual", async () => {
    assertGateFixtures();

    const [targetXml, generatedXml] = await Promise.all([documentXmlOf(TARGET), documentXmlOf(await generateCurrent())]);
    const targetDigest = digest(targetXml);
    const generatedDigest = digest(generatedXml);

    expect(
      targetDigest,
      [
        "O DOCX entregue em disco NÃO está sincronizado com o código gerador atual.",
        `digest em disco : ${targetDigest}`,
        `digest gerado   : ${generatedDigest}`,
        "Auto-cura: npx tsx scripts/ufla-compliance/regen-target-docx.mjs tmp/docx/cpg-target-regenerated.docx",
        "e copie o resultado sobre o DOCX alvo (ou rode o fluxo de importação no app).",
      ].join("\n"),
    ).toBe(generatedDigest);
  });

  it("invariantes mínimos no arquivo entregue (bordas por legenda e espaço entre referências)", async () => {
    assertGateFixtures();
    const xml = await documentXmlOf(TARGET);
    // O sistema de bordas depende da LEGENDA: Tabela <n> fica ABERTA
    // lateralmente com traço duplo em topo/rodapé (NBR 14724 §5.3 / Manual UFLA
    // §3.2.10); Quadro <n> é moldura fechada. O documento entregue traz
    // "Tabela 1 - Comparativo entre processos", então o invariante é por legenda.
    const tblIdx = xml.search(/<w:tbl\b/);
    expect(tblIdx, "o arquivo entregue deve conter tabela nativa").toBeGreaterThanOrEqual(0);
    const before = xml.slice(Math.max(0, tblIdx - 4000), tblIdx);
    const captionParagraph = [...before.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].pop()?.[0] ?? "";
    const captionText = [...captionParagraph.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((m) => m[1])
      .join("")
      .trim();
    const tblBorders = xml.slice(tblIdx).match(/<w:tblBorders>[\s\S]*?<\/w:tblBorders>/)?.[0] ?? "";
    expect(captionText, "tabela entregue deve ter legenda Quadro/Tabela").toMatch(/^(quadro|tabela)\s*\d+/i);
    if (/^tabela/i.test(captionText)) {
      expect(tblBorders, "Tabela deve ser aberta lateralmente (NBR 14724)").toMatch(
        /<w:(left|right|insideV) w:val="none"/,
      );
      expect(tblBorders, "Tabela deve ter traço duplo no topo").toMatch(/<w:top w:val="double"/);
    } else {
      expect(tblBorders, "Quadro deve ter bordas fechadas (sem w:left/right/insideV = none)").not.toMatch(
        /<w:(left|right|insideV) w:val="none"/,
      );
    }
    // primeira referência (após o título REFERÊNCIAS) com w:after="240"
    const refIdx = xml.indexOf("REFERÊNCIAS");
    const afterRefs = xml.slice(refIdx);
    const firstRefPara = afterRefs.match(/<w:p[ >][\s\S]*?<\/w:p>/)?.[0] ?? "";
    expect(firstRefPara, "referência deve ter w:after=240 (espaço simples em branco)").toContain('w:after="240"');
  });
});
