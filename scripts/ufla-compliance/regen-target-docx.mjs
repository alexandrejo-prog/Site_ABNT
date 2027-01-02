/**
 * Regenera o DOCX alvo (resumo expandido CPG) com o código ATUAL via o mesmo
 * caminho de produção usado por tests/ooxml/cpg-norms-all.test.ts:
 *   importDocumentFile(original) → generateCpgDocxBlob(...)
 * Uso: node scripts/ufla-compliance/regen-target-docx.mjs [saida.docx]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { importDocumentFile } = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "import-docx.ts")).href);
const { generateCpgDocxBlob } = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "export-cpg-docx.ts")).href);
const { emptyAcademicFields } = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "ufla-rules.ts")).href);
const { normalizeFieldsForSelectedModel } = await import(pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "work-type-field-normalizer.ts")).href);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = resolve(ROOT, process.argv[2] ?? "tmp/docx/cpg-target-regenerated.docx");

async function main() {
  const originalPath = join(ROOT, "A lavagem do ouro e a lavagem da memória.docx");
  const buf = readFileSync(originalPath);
  const file = new File([buf], "test.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
  console.log("Importando DOCX original...");
  const importResult = await importDocumentFile(file);
  console.log(`Importado: ${importResult.editorText.length} chars de editorText, ${importResult.importedImages.length} imagens, ${importResult.importedTables.length} tabelas`);

  // Espelha EXATAMENTE o fluxo do app: a escolha do modelo CPG na UI passa por
  // updateWorkType → normalizeFieldsForSelectedModel (ex.: e-mails do campo
  // course viram separados por "; "). Sem isso o arquivo entregue diverge do
  // que o app realmente gera (gate E2E compara os dois).
  const fields = normalizeFieldsForSelectedModel({
    ...emptyAcademicFields(),
    ...importResult.fields,
    workType: "resumo_expandido_cpg",
  });

  const blob = await generateCpgDocxBlob({
    fields: {
      ...fields,
      title: fields.title || "TÍTULO",
      author: fields.author || "",
      program: fields.program || "",
      resumo: fields.resumo || "",
      palavrasChave: fields.palavrasChave || "",
      abstractText: fields.abstractText || "",
      keywords: fields.keywords || "",
      referencias: fields.referencias || "",
      course: fields.course || "",
      agradecimentos: "",
    },
    editorText: importResult.editorText,
    importedImages: importResult.importedImages,
    importedTables: importResult.importedTables,
  });

  writeFileSync(OUT, Buffer.from(await blob.arrayBuffer()));
  console.log(`DOCX regenerado: ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
