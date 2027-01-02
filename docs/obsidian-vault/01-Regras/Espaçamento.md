---
aliases: [espaçamento, line-spacing, entrelinha]
tags: [regra, formatação]
---

# Espaçamento

> Regras de espaçamento do Manual UFLA §3.2.

## Espaçamento entre Linhas

| Elemento | Espaçamento | Valor |
|----------|-------------|-------|
| Corpo de texto | 1,5 | 360 twips |
| Citação longa | Simples | 240 twips |
| Referências | Simples | 240 twips |
| Resumo/Abstract | Simples | 240 twips |
| Legendas | Simples | 240 twips |
| Notas de rodapé | Simples | 240 twips |

## Espaçamento entre Parágrafos

- **Padrão:** Sem espaço adicional (só o entrelinha)
- **Após títulos:** Conforme estilos do Word

## Recuo de Primeira Linha

- **Valor:** 1,25 cm (709 twips)
- **Aplicação:** Parágrafos do corpo de texto

## Citação Longa

- **Recuo esquerdo:** 4,0 cm (2268 twips)
- **Sem aspas**
- **Tamanho:** 11 pt
- **Espaçamento:** Simples

## Hanging Indent (Referências)

- **Recuo deslocante:** 0,5 cm (284 twips)
- **Alinhamento:** Esquerda
- **Ordenação:** Alfabética ABNT

## Constantes no Código

```typescript
// src/ufla-rules.ts
UFLA_RULES.spacing = {
  bodyLine: 360,        // 1,5
  singleLine: 240,      // Simples
  paragraphFirstLineTwip: 709,  // 1,25 cm
  citationIndentTwip: 2268,     // 4,0 cm
  referenceHangingTwip: 284     // 0,5 cm
};
```

## Ver também

- [[Margens e Tipografia]]
- [[DECISION-010]] — Paginação
