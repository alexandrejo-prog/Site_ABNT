---
aliases: [artigo, artigo científico, paper]
tags: [tipo, publicacao]
---

# Artigo Científico

> Publicação científica em periódico ou anais de evento.

## Exportador

- `src/export-article-docx.ts`

## Elementos Obrigatórios

1. **Título** centralizado
2. **Autor** centralizado
3. **Resumo** — 150–500 palavras
4. **Abstract** — tradução do resumo
5. **Corpo textual** — introdução, desenvolvimento, conclusão
6. **Referências** — ordem alfabética ABNT

## Elementos Proibidos

- Capa UFLA
- Folha de rosto
- Ficha catalográfica
- Indicadores de impacto
- Sumário

## Diferença vs Monografia

- **Sem** elementos pré-textuais (capa, folha de rosto, ficha)
- **Título e autor** centralizados no início
- **Mais curto** — foco na questão científica

## Campos Obrigatórios no Formulário

- `title` — Título
- `subtitle` — Subtítulo (opcional)
- `author` — Autor
- `resumo` — Resumo
- `abstract` — Abstract
- `keywords` — Palavras-chave
- `keywordsEn` — Keywords

## Validação

- [x] Gate por tipo: `perTypeGate`
- [x] Física PDF: `perTypePhysicalGate`
- [x] Preview diff: `previewDiffGate`

## Referências

- [[Regras UFLA]] §3.1
- [[Regras ABNT]] NBR 6023
- [[Tipos de Trabalho]]
