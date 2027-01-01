# Checklist — PR #22 (`fix/auditoria-ufla-release-2027-01-01`)

> Documento de apoio para conferência final do PR #22
> (https://github.com/alexandrejo-prog/Site_ABNT/pull/22).
> Não altera código, testes, scripts nem workflows.

## Histórico de fingerprints

| Fingerprint | Origem / causa | Estado | Evidência |
|---|---|---|---|
| `6f03d1100d21144e` | Estado anterior à consolidação do PR #22 | Histórico | Fingerprint anterior aos ajustes de CI/auditoria |
| `ba62e732a22c94a8` | Consolidação do PR #22 (`c692491`), incluindo a remoção de `src/original-file-store.ts` (arquivo sem imports) | **Última auditoria completa aprovada** | `artifacts/**`: `overall: passed`, 13/13 gates, regenerado em `2027-01-01T21:52:09.820Z` |
| `50807f631e810c6f` | `d4d5c30`: `acquireLock()` em `scripts/ufla-compliance/run-ufla-audit.ts` cria o diretório de `artifacts/ufla-audit/.audit.lock` com `mkdirSync(..., { recursive: true })` | **Pendente de confirmação pelo `verify-word`** | Fingerprint calculado da fonte; não há `overall: passed` declarado para este novo hash |

### Observações de rastreabilidade

- A remoção de `src/original-file-store.ts` (em `c692491`) mudou o fingerprint
  de `6f03d1100d21144e` para `ba62e732a22c94a8`; artefatos e docs foram
  sincronizados para `ba62e732a22c94a8`.
- `d4d5c30` corrige o `ENOENT: no such file or directory, open
  '...\\artifacts\\ufla-audit\\.audit.lock'` observado no checkout limpo do
  runner `Site-ABNT-Word-Runner`; o `verify-word` anterior falhou nesse ponto em
  `2027-01-01T23:02:51Z`.
- Os artefatos existentes ainda carregam `ba62e732a22c94a8`; o frescor estrito
  para `50807f631e810c6f` depende de nova regeneração/confirmação no runner.
- Commits de apoio documental: `4298438` (docs de estado e follow-up) e o commit
  deste checklist/runbook.

## Pré-requisitos de merge do PR #22

- [ ] PR #22 aberto e apontando para `main` (`state: OPEN`).
- [ ] `e2e` **pass** no commit atual.
- [ ] `verify-linux` **pass** no commit atual.
- [ ] `verify-word` **pass** no commit atual, executado no runner
      `Site-ABNT-Word-Runner` com Word COM 16.0 e Chromium do Playwright.
- [ ] Branch protection da `main` alinhada aos required checks:
      `e2e`, `verify-linux` e `verify-word`.
- [ ] `mergeStateStatus` diferente de `BLOCKED`; `mergeable: MERGEABLE`.
- [ ] Nenhuma falha atual de frescor/fingerprint não resolvida; o fingerprint
      `50807f631e810c6f` confirmado pelo `verify-word` (ou artefatos regenerados
      quando aplicável).
- [ ] Run cancelada `53207864464` ignorada como resíduo; se necessário, remover
      apenas a run cancelada antiga para limpar o status.
- [ ] Falha histórica de 0s em `.github/workflows/pdf-reference-refresh.yml`
      não considerada bloqueio deste PR.

### Comandos de conferência

```bash
gh pr checks 22
gh pr view 22 --json state,mergeable,mergeStateStatus,headRefOid
```

## Itens pós-merge (obrigatórios no follow-up)

- [ ] Corrigir o schema de `.github/workflows/pdf-reference-refresh.yml`:
      falha histórica de 0s sem jobs/logs; validar schema/YAML e execução manual
      no runner com Word.
- [ ] Adicionar `concurrency` e gatilhos únicos para evitar duplicidade
      `push`/`pull_request` em `verify.yml` e `e2e.yml`; validar required checks
      e resíduos de runs canceladas.
- [ ] Manter e monitorar o runner `[self-hosted, windows, word]`; revisar caches
      npm/Playwright pesados (`cache.tgz` ~504 MB) e documentar recuperação.
- [ ] Detalhes e critérios de encerramento: `docs/FOLLOWUP_CI_PR22.md`.
- [ ] Procedimento operacional do runner: `docs/RUNBOOK_WORD_RUNNER.md`.

## Critério final

- **Pronto para merge:** `e2e`, `verify-linux` e `verify-word` em `pass` e
  `mergeStateStatus` liberado.
- **Bloqueado por CI:** qualquer um desses checks pendente/falho ou
  `mergeStateStatus: BLOCKED`.
- **Merged:** PR #22 integrado em `main` com os três required checks verdes.
