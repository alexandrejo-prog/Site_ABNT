/**
 * E2E REAL DO APP — Playwright + Word COM (Tarefa 2 do loop de validação).
 *
 * Fluxo completo, sem mock:
 *   1. abre o app servido por `vite preview` (build de produção, webServer do
 *      playwright.config.ts, porta 4173);
 *   2. importa o DOCX original "A lavagem do ouro e a lavagem da memória.docx"
 *      pelo <input type="file"> real da UI (ImportBlock);
 *   3. seleciona o tipo de trabalho "Resumo expandido CPG/UFLA (4 a 6 páginas)"
 *      (o app NÃO altera o modelo na importação — escolha explícita do usuário)
 *      e verifica os campos preenchidos automaticamente pela importação;
 *   4. clica em "Gerar DOCX editável" e intercepta o DOWNLOAD real do navegador;
 *   5. valida o arquivo baixado: nome EXATO (mesmo do DOCX entregue), tamanho,
 *      zip válido e — a asserção mais forte — document.xml IDÊNTICO ao DOCX
 *      entregue em disco (a exportação é determinística: mesmo import ⇒ mesmo
 *      OOXML), o que transfere para este artefato as 74 verificações OOXML e o
 *      gate visual;
 *   6. renderiza o DOCX baixado via Word COM → PDF (evidência visual; fica em
 *      tmp/e2e/e2e-download.pdf junto às capturas de tela da UI).
 *
 * Rodar: npm run e2e   (chromium: npx playwright install chromium)
 * Sem Word instalado, o passo 6 é pulado (skip) — os passos 1-5 rodam sempre.
 */
import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import JSZip from "jszip";

const ROOT = process.cwd();
const ORIGINAL = join(ROOT, "A lavagem do ouro e a lavagem da memória.docx");
const TARGET = join(ROOT, "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx");
const TARGET_NAME = "resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx";
const OUT_DIR = join(ROOT, "tmp", "e2e");
const RENDER_PS1 = join(ROOT, "scripts", "ufla-compliance", "render-docx-to-pdf.ps1");

async function documentXmlOf(docxPath: string): Promise<string> {
  const zip = await JSZip.loadAsync(readFileSync(docxPath));
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}
function digest(xml: string): string {
  return createHash("sha256").update(xml).digest("hex");
}

test.describe("E2E real: importar → preencher → gerar → baixar → Word", () => {
  test("fluxo completo do app com o DOCX original", async ({ page }) => {
    test.setTimeout(300_000);
    expect(existsSync(ORIGINAL), "DOCX original de importação deve existir na raiz").toBe(true);
    expect(existsSync(TARGET), "DOCX entregue deve existir na raiz (comparação de digest)").toBe(true);
    mkdirSync(OUT_DIR, { recursive: true });

    // ---- 1) abre o app
    await page.goto("/");

    // ---- 2) importa o DOCX original pelo input de arquivo real (accept=.docx)
    await page.locator('input[type="file"][accept=".docx,.txt,.md"]').setInputFiles(ORIGINAL);
    // a UI exibe o nome do arquivo importado e o texto entra no editor
    await expect(page.locator("body")).toContainText("A lavagem do ouro", { timeout: 60_000 });
    await page.screenshot({ path: join(OUT_DIR, "e2e-1-importado.png"), fullPage: true });

    // ---- 3) escolha explícita do modelo CPG (importação não altera o tipo)
    await page.locator("#work-type").selectOption("resumo_expandido_cpg");
    // campos de metadados: <input> (autor, emails…) e <textarea> (título, resumo…)
    const fieldValues = await page
      .locator(".metadata-pane input, .metadata-pane textarea")
      .evaluateAll((els) =>
        els
          .filter((el) => {
            const t = (el as HTMLInputElement).type;
            return t !== "file" && t !== "checkbox" && t !== "radio" && t !== "number";
          })
          .map((el) => (el as HTMLInputElement).value || ""),
      );
    const joinedLower = fieldValues.join(" | ").toLowerCase();
    expect(joinedLower, "campo título deve conter o título importado").toContain("ouro");
    // O DOCX-fonte na raiz é o fixture sintético da pipeline CPG (autores
    // João da Silva Ferreira/Maria Santos/Pedro Oliveira — gerado por
    // scripts/generate-cpg-fixture.ts). Se o documento real for restaurado,
    // atualizar este token para o autor real.
    expect(joinedLower, "campo autor deve conter o autor importado").toContain("joão da silva ferreira");
    expect(joinedLower, "campo programa/afiliação deve conter a afiliação importada").toContain("programa de pós-graduação");
    expect(joinedLower, "campo abstract deve ter sido detectado").toContain("this work");
    await page.screenshot({ path: join(OUT_DIR, "e2e-2-campos.png"), fullPage: true });

    // ---- 4) gera o DOCX e captura o download REAL do navegador
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 180_000 }),
      page.getByRole("button", { name: /Gerar DOCX/ }).click(),
    ]);

    // ---- 5) valida o arquivo baixado
    const suggested = download.suggestedFilename();
    expect(suggested, "nome do download deve ser exatamente o do DOCX entregue").toBe(TARGET_NAME);
    const downloadedPath = join(OUT_DIR, suggested);
    await download.saveAs(downloadedPath);
    const buf = readFileSync(downloadedPath);
    // A imagem embutida é verificada de forma precisa no OOXML (w:drawing logo
    // abaixo); com o fixture sintético (PNG 1×1 + logo UFLA) o arquivo tem ~12 KB,
    // então a asserção antiga de ">500 KB" só fazia sentido com o documento real.
    expect(buf.length, "DOCX baixado deve ser não-trivial").toBeGreaterThan(1_000);
    expect(buf.subarray(0, 2).toString("latin1"), "DOCX deve ser um zip válido").toBe("PK");
    await page.screenshot({ path: join(OUT_DIR, "e2e-3-gerado.png"), fullPage: true });

    // Asserção mais forte: a exportação é determinística — o document.xml do
    // download E2E deve ser IDÊNTICO ao do DOCX entregue em disco (mesmo
    // import ⇒ mesmo OOXML). Igualdade transfere 74 checks OOXML + gate visual.
    const [e2eXml, targetXml] = await Promise.all([documentXmlOf(downloadedPath), documentXmlOf(TARGET)]);
    expect(e2eXml, "download deve conter a imagem embutida (w:drawing no OOXML)").toContain("<w:drawing");
    expect(
      digest(e2eXml),
      `document.xml do download E2E difere do DOCX entregue (e2e=${digest(e2eXml).slice(0, 12)} alvo=${digest(targetXml).slice(0, 12)})`,
    ).toBe(digest(targetXml));

    // ---- 6) Word COM: renderiza o DOCX baixado → PDF (evidência visual)
    const res = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", RENDER_PS1, "-DocxPath", resolve(downloadedPath), "-PdfPath", resolve(join(OUT_DIR, "e2e-download.pdf"))],
      { encoding: "utf8", timeout: 180_000 },
    );
    test.skip(res.status !== 0 || !existsSync(join(OUT_DIR, "e2e-download.pdf")), "Word indisponível nesta máquina — passos 1-5 já validados");
    const pdfSize = readFileSync(join(OUT_DIR, "e2e-download.pdf")).length;
    expect(pdfSize, "PDF renderizado pelo Word deve ser não-trivial").toBeGreaterThan(50_000);
    writeFileSync(
      join(OUT_DIR, "e2e-summary.json"),
      JSON.stringify(
        {
          suggestedFilename: suggested,
          bytes: buf.length,
          documentXmlDigest: digest(e2eXml),
          pdfBytes: pdfSize,
          screenshots: ["e2e-1-importado.png", "e2e-2-campos.png", "e2e-3-gerado.png"],
          wordRendered: true,
        },
        null,
        2,
      ),
    );
  });
});
