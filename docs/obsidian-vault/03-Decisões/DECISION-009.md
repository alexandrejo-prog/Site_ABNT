---
aliases: [DECISION-009, paisagem, tabela larga]
tags: [decisão, paisagem, tabela]
date: 2026-08-15
status: implementado
---

# DECISION-009 — Paisagem para Tabelas Largas

> DECISÃO CANÔNICA — Registrar toda decisão normativa/técnica em `docs/decisions/NNN-*.md`

## Contexto

Tabelas com 6+ colunas ou largura > 8504 twips (área útil em retrato) não cabem na formatação A4 retrato padrão.

## Decisão

Tabelas largas devem ser emitidas em **seção paisagem própria** com `w:orient="landscape"` e w/h trocados (16838×11906 twips).

## Implementação

1. **Detecção:** `tableNeedsLandscape` em `src/export-docx.ts`
   - Orientação de origem (importada)
   - Largura OOXML > retrato útil
   - 6+ colunas (`LANDSCAPE_MIN_COLUMNS`)

2. **Exportação:** `sectionRuns` + `landscapePage`
   - w:h trocados (11906×16838 → 16838×11906)
   - Numeração continuada (sem reinício)

3. **Validação:**
   - `ooxml-checks`: aceita A4-paisagem
   - `perTypePhysicalGate`: aceita retrato OU paisagem
   - `analyze-per-type-pdfs`: conta páginas paisagem físicas

## Validação Física

- Monografia com tabela 7 colunas → página 9 em A4-paisagem (842×595 pt)
- Demais páginas em A4-retrato

## Referências

- `UFLA_RULES.page` em `src/ufla-rules.ts`
- `landscapePage` em `src/export-docx.ts`
- Testes: `landscape-sections.test.ts` (4/4)
