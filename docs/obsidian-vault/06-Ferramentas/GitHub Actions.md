---
aliases: [github-actions, CI/CD, workflow, auditoria automática]
tags: [ferramenta, CI/CD, automação]
---

# GitHub Actions

> Automação de CI/CD para o projeto Site_ABNT.

## Workflows

### 1. verify.yml — Verificação Básica
- **Trigger:** push, pull_request
- **Steps:** lint → test → build → ci-checks
- **Runner:** ubuntu-latest
- **Tempo:** ~2-3 minutos

### 2. e2e.yml — Testes E2E + Lighthouse
- **Trigger:** push, pull_request
- **Steps:** playwright → lighthouse
- **Runner:** ubuntu-latest
- **Tempo:** ~5-7 minutos

### 3. ufla-audit.yml — Auditoria Completa ⭐
- **Trigger:** push (main), PR, workflow_dispatch
- **Modes:**
  - `ci`: sem Word (ubuntu) — roda sempre
  - `full`: com Word (self-hosted) — só quando solicitado
- **Steps:** lint → typecheck → test → build → audit
- **Notificações:** cria Issue em caso de falha
- **Bloqueio:** configured via branch protection

### 4. pdf-regression.yml — Regressão PDF
- **Trigger:** pull_request, workflow_dispatch
- **Runner:** self-hosted, windows, word
- **Steps:** compara PDF atual vs referência commitada

### 5. pdf-reference-refresh.yml — Atualizar Referência
- **Trigger:** workflow_dispatch (manual)
- **Runner:** self-hosted, windows, word
- **Steps:** regenera referência e abre PR

## Configuração de Branch Protection

Para bloquear merge quando a auditoria falhar:

1. **Settings** > **Branches** > **Branch protection rules**
2. Adicionar regra para `main`:
   - ✅ Require status checks to pass
   - ✅ Require branches to be up to date
   - Status checks: `UFLA Audit (ci)`
   - ✅ Require conversation resolution

## Artefatos

Todos os workflows geram artefatos em `artifacts/`:
- `ufla-compliance/report.md` — Relatório canônico
- `ufla-compliance/gates.json` — Status dos gates
- `lighthouse/` — Relatórios de performance

## Runner Self-Hosted

Para auditoria completa com Word:

```bash
# No Windows com Word instalado:
./config.cmd --url https://github.com/org/repo --labels self-hosted,windows,word
```

## Ver também

- [[Auditoria UFLA]]
- [[n8n Self-hosted]]
