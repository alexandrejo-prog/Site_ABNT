# DEFEITOS CONHECIDOS — Site_ABNT / UFLA

> Evidência canônica da última auditoria completa: **2027-01-01T21:52:09.820Z**,
> `sourceFingerprint` **`ba62e732a22c94a8`**, `overall: passed` (13/13 gates).
> Estado atual da fonte no PR #22 (`d4d5c30`): `sourceFingerprint`
> **`50807f631e810c6f`**, **pendente de confirmação pelo `verify-word`**
> (não há `overall: passed` para o novo hash). Evidência canônica:
> `artifacts/ufla-compliance/report.md` e `artifacts/ufla-audit/gates.json`.

## Estado do PR #22 (commit `d4d5c30`)

- **`d4d5c30`** — `scripts/ufla-compliance/run-ufla-audit.ts`: `acquireLock()` agora executa `mkdirSync(dirname(LOCK), { recursive: true })` antes de gravar `artifacts/ufla-audit/.audit.lock`; corrige o `ENOENT` observado no runner `Site-ABNT-Word-Runner` em checkout limpo.
- **Fingerprint:** a fonte atual calcula **`50807f631e810c6f`** (o anterior era **`ba62e732a22c94a8`**). O novo hash está **pendente de confirmação pelo `verify-word`**; os artefatos em `artifacts/**` continuam com a evidência da auditoria `ba62e732a22c94a8` (`overall: passed`, 13/13 gates, `2027-01-01T21:52:09.820Z`).
- **Rastreabilidade:** `ba62e732a22c94a8` registra a consolidação do PR #22 (`c692491`), incluindo a remoção de `src/original-file-store.ts` (sem imports), que mudou o fingerprint de `6f03d1100d21144e` para `ba62e732a22c94a8`; os artefatos/docs foram sincronizados para esse hash.
- **CI:** `verify-word` precisa revalidar `d4d5c30` no runner; ver `docs/FOLLOWUP_CI_PR22.md`.

## Bugs reais abertos (bloqueantes para conformidade plena)

Nenhum. Os quatro bloqueios da rodada anterior foram fechados e revalidados
pelo Word COM na auditoria oficial de 2027-01-01.

## Fechados na rodada 2027-01-01

1. **Gate expandido por tipo (`perTypeGate`)** — 15/15 passed, inclusive `tcc`,
   `projeto_pesquisa`, `monografia_draft`, `dissertacao_draft` e `tese_draft`.
   Fechados: grade física da banca (≥3 linhas), local/ano e ficha catalográfica
   do projeto, natureza oficial com `formatUflaPpgProgram` e folha de aprovação.
2. **`ooxmlGate`** — 0 achados (antes 5: `body-spacing-1-5`,
   `body-first-line-indent`, `body-justified`, `toc-style`, `table-source`).
   Corrigidos em `src/export-docx.ts`, `src/docx-render-core.ts`,
   `src/docx-styles.ts` e `src/preview-html.ts`; DOCX normalizado regenerado
   pelo script oficial `generate-normalized.ts`.
3. **`previewDiffGate`** — 6/6 templates passed com Δpáginas = 0; preview passou
   a quebrar páginas nos mesmos limites do DOCX/Word (títulos `heading1`,
   referências de artigo/CPG na mesma página quando cabem, ficha no projeto).
4. **`codeGate`/`fullComplianceGate`** — npm test 1941 passed / 10 skipped /
   0 failed (239 arquivos; 1951 testes); ambos os gates passed.

## Flakes observados

- `tests/editor/app-preview-flow.test.tsx:49`: timeout esperando o diálogo de
  pré-visualização sob carga paralela do `npm test` (observado uma vez em
  2027-01-01; passou isoladamente 3/3 e passou na execução final do `npm test`).
  Não é falha reproduzível de produto, mas deve ser monitorado.
- `tests/preservation/tables-preservation.test.ts`: round-trip vivo pesado sob
  carga paralela estourou o timeout padrão de 5s; timeout ajustado para 30s
  sem alterar asserções (passou na auditoria oficial).

## Pendências de regeneração e ambiente

- `artifacts/**` foi regenerado pela execução oficial `npm run ufla:audit` em
  2027-01-01; não houve edição manual. `report.md`, `gates.json` e
  `rendered-analysis.json` estão com a mesma impressão digital
  `ba62e732a22c94a8` (gerada em `2027-01-01T21:52:09.820Z`). Após `d4d5c30`, a fonte calcula `50807f631e810c6f`; os artefatos só serão considerados frescos para o novo hash depois de nova regeneração/confirmação pelo `verify-word`.
- O Chromium do Playwright não estava instalado no ambiente; foi instalado com
  `npx playwright install chromium` (Chrome for Testing 151 / Headless Shell).
  Sem esse passo o `ufla:audit` falha em `compare-preview-docx.ts`.
- `artifacts/ufla-compliance/gates-per-type.json`: fechado nesta rodada —
  `regenerate-official-artifacts.ts` grava o JSON auxiliar com o resultado ao
  vivo de `runPerTypeGates()` na mesma rodada (sem data stale).
- `scripts/ufla-compliance/check-pdf-reference.ts`: fechado nesta rodada —
  `!wordAvailable` retorna `passed: false`; `npm run ufla:pdfref` sem Word sai
  com código != 0.

## Limitações externas / dependências

- **Word COM:** a auditoria completa e a renderização física exigem Microsoft
  Word no Windows (versão detectada: 16.0). Em ambiente sem Word, `ci-checks.ts`
  agora registra `skipped-no-word` como estado não aprovado; não há declaração de
  conformidade plena sem Word.
- **Manual UFLA / `Regras/`:** a fonte normativa externa (Manual UFLA 6ª ed.,
  hash `49929de3…ca66`) e eventuais guias em `Regras/` não são gerados pelo
  repositório. Mudança de edição exige atualização da fonte/manual e nova
  auditoria.
- **Playwright:** a comparação visual preview↔DOCX depende do Chromium instalado
  localmente; em CI é necessário `npx playwright install chromium`.
- **PDFs por tipo:** os PDFs são renderizados pelo Word; sem Word não há
  validação física real dos 15 tipos, e o gate deve reprovar explicitamente.
