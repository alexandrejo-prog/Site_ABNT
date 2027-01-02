---
aliases: [margens, tipografia, fonte, tamanho]
tags: [regra, formatação]
---

# Margens e Tipografia

> Constantes de formatação do Manual UFLA §3.2.

## Margens (A4)

| Margem | Medida | Twips |
|--------|--------|-------|
| Superior | 3,0 cm | 1701 |
| Esquerda | 3,0 cm | 1701 |
| Inferior | 2,0 cm | 1134 |
| Direita | 2,0 cm | 1134 |

**Área útil:** 8504 × 14004 twips

## Tipografia

### Fonte Principal
- **Família:** Times New Roman
- **Cor:** Preta (`#000000`)
- **Tamanho corpo:** 12 pt (24 half-points)

### Tamanhos por Elemento

| Elemento | Tamanho | Espaçamento |
|----------|---------|-------------|
| Corpo de texto | 12 pt | 1,5 |
| Citação longa | 11 pt | Simples |
| Referências | 12 pt | Simples |
| Legendas | 11 pt | Simples |
| Notas de rodapé | Menor | Simples |
| Paginação | 10 pt | Simples |

## Constantes no Código

```typescript
// src/ufla-rules.ts
UFLA_RULES.margins = {
  topCm: 3.0,
  leftCm: 3.0,
  bottomCm: 2.0,
  rightCm: 2.0
};

UFLA_RULES.typography = {
  fontFamily: "Times New Roman",
  bodySizePt: 12,
  citationSizePt: 11,
  // ...
};
```

## Ver também

- [[Regras UFLA]]
- [[Espaçamento]]
