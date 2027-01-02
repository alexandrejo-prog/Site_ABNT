---
aliases: [checklist-14, 14 correções]
tags: [checklist, correção]
status: concluído
date: 2026-08-16
---

# Checklist-14 — 14 Correções

> Status: ✅ **100% CONCLUÍDO** (16/08/2026)
> Arquivo original: `docs/historico/checklists/checklist-14-correcoes.md`

## Resumo

| Métrica | Valor |
|---------|-------|
| **Itens** | 14/14 `[x]` |
| **Testes novos** | 32 |
| **Suíte** | 217 arquivos, 1731 testes (10 skipped) |
| **Gates** | 11/11 passed |

## Itens

### A1–A4 (Implementados em 16/08)
- [x] **A1** — Token OMML corrompido não derruba export/preview
- [x] **A2** — Importação avisa perda de formatação
- [x] **A3** — Placeholder de imagem inválida
- [x] **A4** — Registry OMML escopado por geração

### B5–B7 (Implementados em 16/08)
- [x] **B5** — Dead code removido
- [x] **B6** — ooxmlGate computado
- [x] **B7** — Tab direito unificado

### C8–C14 (Implementados em 16/08)
- [x] **C8** — Exportadores deduplicados
- [x] **C9** — Layout consolidado
- [x] **C10** — Upload de ficha valida magic bytes
- [x] **C11** — Citação sem falso-positivo
- [x] **C12** — Importação limitada (60 MB + 500 MB descompressão)
- [x] **C13** — Modal devolve foco (WCAG 2.4.3)
- [x] **C14** — Rascunhos corrompidos viram aviso

## Testes Novos

| Módulo | Testes |
|--------|--------|
| ooxml-gate | 5 |
| image-asset-utils | 6 |
| ficha-upload | 3 |
| import-limits | 5 |
| modal-focus | 1 |
| draft-corruption | 6 |
| citation C11 | 6 |
| **Total** | **32** |

## Ver também

- [[Checklist-15]]
- [[Status Atual]]
