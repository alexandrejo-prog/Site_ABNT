# CHANGELOG — Site_ABNT / UFLA

> Status canônico e evidência atual: `docs/STATUS_ATUAL.md` e
> `artifacts/ufla-compliance/report.md`. Este arquivo registra apenas o histórico
> das rodadas e as ressalvas de cada execução.

## 2027-01-01 — Correções de CI e lock da auditoria (PR #22) — PENDENTE DE CONFIRMAÇÃO

### Alterações
- `scripts/ufla-compliance/run-ufla-audit.ts` (`d4d5c30`): `acquireLock()` cria o diretório de `artifacts/ufla-audit/.audit.lock` com `mkdirSync(..., { recursive: true })` antes de gravar o lock; corrige o `ENOENT` no runner `Site-ABNT-Word-Runner` em checkout limpo.
- `src/original-file-store.ts` removido na consolidação do PR #22 (`c692491`): arquivo sem imports; a remoção alterou o fingerprint de `6f03d1100d21144e` para `ba62e732a22c94a8`, regenerado e sincronizado em `artifacts/**` e docs na auditoria de 2027-01-01 (`overall: passed`, 13/13 gates, `2027-01-01T21:52:09.820Z`).
- A alteração de `d4d5c30` em `scripts/` muda o `sourceFingerprint` calculado da fonte para **`50807f631e810c6f`**.

### Estado da validação
- Fingerprint **`50807f631e810c6f`**: **pendente de confirmação pelo `verify-word`** no runner; não há declaração de `overall: passed` para este novo hash.
- O `verify-word` anterior (run `53207893093`, commit `9b83ca2`) falhou em `23:02:51Z` com `ENOENT` em `artifacts/ufla-audit/.audit.lock`; o commit `d4d5c30` corrige essa causa.
- `ba62e732a22c94a8`: evidência histórica da última auditoria completa (`13/13 gates passed`, `overall: passed`), preservada em `artifacts/**` até nova regeneração.
- Follow-up pós-merge: `docs/FOLLOWUP_CI_PR22.md`.

## 2027-01-01 — Auditoria pós-correção (13/13 gates) — FULL COMPLIANCE APROVADO

### Alterações
- `src/export-docx.ts`: `simpleParagraph` restaurado (pré-textuais em linha simples); parágrafos de conteúdo de apêndices/anexos/índice em corpo 1,5/recuo; fallback `Fonte: elaborado pelo autor.` sem duplicar quando há fonte próxima (tabela/imagem/`source`); títulos de apêndices/anexos e títulos repetidos fora do sumário (TOC sem entradas duplicadas); natureza de dissertação/tese com `formatUflaPpgProgram`; folha de aprovação com ≥3 linhas de banca (placeholders `Prof.(a) Dr.(a)` e espaçamento 1100 twips); `SUMÁRIO` com estilo `TOC`.
- `src/docx-styles.ts`: estilo `TOC` e estilo `ufla_titulo_duplicado` (título visual sem entrada no TOC).
- `src/docx-render-core.ts`: `simpleParagraph` de corpo com 1,5/recuo; `sourceParagraph` prefixa `Fonte:` quando ausente.
- `src/export-research-project-docx.ts`: local/ano com `before` 4000 twips; página de ficha catalográfica em caixa mista após a folha de rosto; `SUMÁRIO` com estilo `TOC`.
- `src/preview-html.ts`: natureza oficial; quebra de página do preview alinhada ao Word antes de `heading1` (exceto moldura de parte); `calculateRealPages` com quebras forçadas; ficha do projeto no preview; referências de artigo/CPG na mesma página quando cabem.
- `scripts/ufla-compliance/regenerate-official-artifacts.ts`: grava `artifacts/ufla-compliance/gates-per-type.json` na mesma rodada.
- Testes: expectativas de paginação do DOCX normalizado atualizadas para o novo artefato (`start=18 ↔ folha 18 = 18`); regex de títulos pós-textuais mantida; timeout de 30s no round-trip pesado de tabelas (sem afrouxar asserções).
- `artifacts/ufla-compliance/normalized-dissertacao.docx` e PDF gerados pelos scripts oficiais; demais artefatos e snapshot regenerados por `npm run ufla:audit`.

### Auditoria oficial executada
- `npm run ufla:audit`: **exit 0 / `overall: passed`**, 165s, `sourceFingerprint` **`ba62e732a22c94a8`**, regenerado em `2027-01-01T21:52:09.820Z`.
- Gates: **13/13 passed** — `codeGate`, `ooxmlGate`, `contentPreservationGate`, `renderedLayoutGate`, `fullComplianceGate`, `perTypeGate`, `formatsCrossGate`, `perTypePhysicalGate`, `previewDiffGate`, `previewPdfReferenceGate`, `coverageDocxPdfGate`, `tocPageConsistencyGate`, `footnotePhysicalGate`.
- `renderedLayoutGate`: Word COM sem reparo, 276 páginas, 0 overlaps/cutoffs/em branco; `perTypeGate` 15/15; `perTypePhysicalGate` 15/15.
- `previewDiffGate` 6/6 (Δpáginas = 0); `ooxmlGate` 0 achados; `tocPageConsistencyGate` 11 seções principais, 0 divergências.
- `npm test` (codeGate): 1941 passed / 10 skipped / 0 failed (239 arquivos; 1951 testes).
- `npx tsc --noEmit -p tsconfig.json`, `npx tsc --noEmit -p tsconfig.scripts.json` e `npx eslint "src/**/*.{ts,tsx}" "tests/**/*.{ts,tsx}"`: exit 0.

### Saída bruta (resumo final)
```text
===== [ufla:audit] RESUMO (165s) =====
  codeGate: passed
  ooxmlGate: passed
  contentPreservationGate: passed
  renderedLayoutGate: passed
  fullComplianceGate: passed
  perTypeGate: passed
  formatsCrossGate: passed
  perTypePhysicalGate: passed
  previewDiffGate: passed
  previewPdfReferenceGate: passed
  coverageDocxPdfGate: passed
  tocPageConsistencyGate: passed
  footnotePhysicalGate: passed
  overall: passed
  conclusion: Renderização, preservação, OOXML e análise física revalidados com evidência atual (Word + PDF + OOXML). FULL COMPLIANCE GATE APROVADO — DOCX gerado conforme o Manual de Normalização da UFLA: pré-textuais, textuais, pós-textuais, referências/citações, figuras, seções, tabelas com w:tblHeader, equações OMML nativas, paginação e física PDF com detecção real de imagens (12), tabelas (61) e equações (0; física OMML validada na fixture eq-fixture).
```

## 2027-01-01 — Fechamento documental, resíduo de gate e auditoria real

### Alterações
- `scripts/ufla-compliance/check-pdf-reference.ts:48-55`: `!wordAvailable` agora
  retorna `passed: false` (ação `skipped-no-word` com falha explícita). O CLI
  standalone `npm run ufla:pdfref` deixa de sair com código 0 quando o Word não
  está disponível.
- Criados/atualizados `CHANGELOG.md`, `docs/DEFEITOS_CONHECIDOS.md`,
  `docs/STATUS_ATUAL.md` e `context.md`.
- `artifacts/**` e snapshot regenerados exclusivamente por `npm run ufla:audit`
  (nenhuma edição manual de artefato).

### Auditoria oficial executada
- Primeira execução de `npm run ufla:audit` parou em `compare-preview-docx.ts`
  porque o Chromium do Playwright não estava instalado. Foi executado
  `npx playwright install chromium` (Chrome for Testing / Headless Shell 151).
- Segunda execução de `npm run ufla:audit`: **exit 1 / `overall: failed`**, 134s,
  `sourceFingerprint` **`109d6a5d17aa5292`**.
- Gates: **8 passed / 5 failed** (`codeGate`, `ooxmlGate`, `fullComplianceGate`,
  `perTypeGate`, `previewDiffGate` failed). Passaram: `contentPreservationGate`,
  `renderedLayoutGate`, `formatsCrossGate`, `perTypePhysicalGate`,
  `previewPdfReferenceGate`, `coverageDocxPdfGate`, `tocPageConsistencyGate`,
  `footnotePhysicalGate`.
- `renderedLayoutGate`: 272 páginas, Word abriu sem reparo, 0 overlaps/cutoffs/
  páginas em branco; `perTypePhysicalGate`: 15/15 DOCX renderizados pelo Word e
  validados fisicamente (A4 e paginação OOXML↔PDF), 0 falhas.
- `perTypeGate`: 10/15 passed; falharam `tcc`, `projeto_pesquisa`,
  `monografia_draft`, `dissertacao_draft`, `tese_draft` por layout físico de
  capa/folha de aprovação/folha de rosto/ficha.
- `previewDiffGate`: 0/6 templates passed no gate estrito (todos com
  `Δpáginas = 1`; similaridades 0.920–1.000). O `report.md` foi regenerado com o
  status real `failed`.
- `ooxmlGate`: 5 achados estruturais no DOCX normalizado (`body-spacing-1-5`,
  `body-first-line-indent`, `body-justified`, `toc-style`, `table-source`).
- `npm test` isolado final: **exit 1 — 1938 passed / 3 failed / 10 skipped
  (239 arquivos; 1951 testes)**. Falhas: `physical-analysis-gates.test.ts`
  (`ooxmlGate`), `mojibake-per-type.test.ts` (`tcc`) e
  `preview-docx-diff.test.ts` (gate estrito). Na execução interna da regeneração
  o `codeGate` registrou **1937 passed / 4 failed**, incluindo também
  `fullComplianceGate` antes da regravação final do artefato.
- `npx tsc --noEmit -p tsconfig.json`, `npx tsc --noEmit -p
  tsconfig.scripts.json` e `npx eslint "src/**/*.{ts,tsx}"
  "tests/**/*.{ts,tsx}"`: exit 0, sem saída.
- Build (`npm run build` na etapa VERIFY do audit): OK.

**Ressalva:** conformidade plena NÃO foi declarada. O relatório canônico
(`artifacts/ufla-compliance/report.md`) está marcado como `overall: FAILED` e
"Conformidade UFLA NÃO declarada nesta rodada".

## 2027-01-01 — Rodada A-06 / M-03 / M-04

### Alterações
- A-06: `gate.ts` substituiu o stub `checkFooters()` por validação real de notas
  (`word/footnotes.xml`, referências e campo `PAGE` em rodapé); PDF ausente ou
  inválido reprova; `major` passa a reprovar (`passed` exige zero critical e zero
  major); `compliant` exige zero gaps; `ci-checks.ts` não converte mais artefato
  ausente ou `skipped-no-word` em aprovação; `compare-preview-docx.ts` passou a
  exigir similaridade ≥ 0.90 e `Δpáginas = 0`, com falha explícita sem Word;
  `run-gate-per-type.ts` propaga o PDF irmão; `artifact-guard.ts` falha de forma
  explícita quando falta artefato; teste de fidelidade exige Word e limiares
  estritos.
- M-03: `validate-pagination.ts` classifica como pré-textuais somente as seções
  anteriores à primeira seção com `headerReference`; seções textuais seguintes
  sem header próprio (ex.: paisagem) continuam textuais.
- M-04: `ooxml-checks.ts` valida ocorrência real de fonte, espaçamento 1,5,
  recuo, justificação e fontes de tabelas/legendas por parágrafo de corpo;
  `settings.xml` ausente gera erro `settings-missing`; `toc-style` permanece
  erro e não é rebaixado a warning.
- Testes diretos adicionados em `gate.test.ts`, `ooxml-gate.test.ts` e
  `pagination-physical-validation.test.ts`.

### Verificação da rodada
- `tsc` principal/scripts e eslint: exit 0.
- Testes focados iniciais: `2 failed | 70 passed` (falhas esperadas por artefato
  antigo de preview e por PDF por tipo desatualizado).
- `npm test` inicial: `5 failed files | 7 failed tests | 1934 passed`.
- `eslint` de `scripts/ufla-compliance`: indisponível — o ESLint 9 ignora o
  diretório `scripts/` no config atual (exit 2 "all files ignored").
- **Ressalva:** as falhas de `tcc`/`projeto_pesquisa` e o `ooxmlGate` só foram
  fechados como diagnóstico real na auditoria oficial de 2027-01-01 acima.

## Rodada C-04 / M-06

- Restauradas as fixtures rastreadas `TEMPLATE_Manual - Formato padrao.docx` e
  `teste-final.docx` via `git restore --source=HEAD`.
- Regeneradas localmente (untracked) a fixture CPG
  `A lavagem do ouro e a lavagem da memória.docx` e o DOCX alvo via comandos
  oficiais (`scripts/generate-cpg-fixture.ts` e
  `scripts/ufla-compliance/regen-target-docx.mjs`).
- `skills/ufla-docx-compliance/src/docx-analyzer.ts`: validação do negrito do
  título detectado (`referenceTitleHasBold`, `refTitleBoldStates`,
  `refBoldTitle`) para não aprovar título sem negrito.
- Testes C-04/M-06 ajustados: 6 arquivos / 177 testes passaram; `tsc` e `eslint`
  exit 0.
- **Ressalva:** `npm test` completo ficou com 2 arquivos / 4 testes falhando por
  drift de `artifacts/**` e snapshot (`artifact-freshness` 3 falhas;
  `preview-snapshot` 1 falha). O drift foi registrado, não mascarado.

## Rodada C-01 .. B-02

- Itens com rastreamento local verificável:
  - **C-01** — negrito das referências isolado por exportador
    (`tests/export/field-sections-article-cpg.test.ts`).
  - **C-02** — campos de conteúdo chegam ao DOCX de Artigo e CPG
    (`tests/export/field-sections-article-cpg.test.ts`).
  - **C-03** — preview dos 8 formatos da Coleção alinhado ao exportador de artigo
    (`tests/rendering/preview-collection.test.ts`).
  - **C-04 / M-06** — validação de negrito do título no analisador e fixtures
    (ver seção acima).
  - **A-05 / B-01** — guarda de mojibake nos arquivos tocados
    (`tests/export/export-docx.test.ts:557`).
- **Ressalva:** não há registro textual isolado de **B-02** nos documentos deste
  workspace; o bloco C-01..B-02 permanece rastreado pelos testes e pelo diff das
  rodadas anteriores, sem detalhamento inventado nesta entrada.
