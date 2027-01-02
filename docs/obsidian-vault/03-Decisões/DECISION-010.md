---
aliases: [DECISION-010, paginação, numeração]
tags: [decisão, paginação]
date: 2026-08-15
status: implementado
---

# DECISION-010 — Paginação Contínua

> DECISÃO CANÔNICA — Registrar toda decisão normativa/técnica em `docs/decisions/NNN-*.md`

## Contexto

A paginação do DOCX gerado deve seguir o Manual UFLA §3.1: contagem contínua a partir da folha de rosto.

## Decisão

1. **Folha de rosto = página 1**
2. **Numeração visível inicia na Introdução** com o valor contado
3. **Pré-textuais sem número visível** (mas contam na sequência)
4. **Sumário lista páginas reais** (não reinicia em 1)

## Implementação

### Exportação
- `calculateTextualStartPage`: contagem a partir da folha de rosto
- `w:pgNumType w:start`: só na primeira seção textual
- Header com número de página explícito

### Preview
- Usa o MESMO `calculateTextualStartPage`
- Entradas pré-textuais no TOC (FICHA, RESUMO, ABSTRACT...)
- Páginas corretas no sumário

### Validação
- `ooxml-checks`: valida `pgNumType start`
- `perTypePhysicalGate`: paginação OOXML↔PDF
- `previewPdfReferenceGate`: compara com referência commitada

## Exemplos

| Tipo | Pág. folha rosto | Pág. introdução | Total |
|------|-----------------|-----------------|-------|
| Monografia | 1 | 6 | 8+ |
| Dissertação | 1 | 7 | 9+ |
| Tese | 1 | 7 | 9+ |
| Projeto | 1 | 2 | 3+ |

## Referências

- `calculateTextualStartPage` em `src/export-docx.ts`
- Testes: `preview-snapshot.test.ts` (14 testes)
- Gate: `previewPdfReferenceGate`
