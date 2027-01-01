---
aliases: [resumo CPG, CPG, resumo expandido]
tags: [tipo, CPG]
---

# Resumo CPG

> Formato da Comissão de Pós-Graduação (CPG) da UFLA.

## Exportador

- `src/export-cpg-docx.ts`

## Formatos Suportados

1. **Resumo Simples** — formato compacto
2. **Resumo Expandido** — com desenvolvimento
3. **Artigo Completo** — formato extenso

## Elementos Obrigatórios

1. **Título**
2. **Autores** com afiliações
3. **Resumo** — 150–500 palavras
4. **Abstract** — tradução do resumo
5. **Desenvolvimento** (resumo expandido/artigo)
6. **Referências**

## Elementos Proibidos

- Capa UFLA
- Folha de rosto
- Sumário
- Paginação (suprimida)
- Apêndices/Anexos

## Regras Específicas CPG

### Margens
- Superior: 3,5 cm
- Inferior: 2,5 cm
- Laterais: 3,0 cm

### Tipografia
- **Corpo:** Times New Roman 12 pt
- **Legendas:** Helvetica 10 pt negrito
- **E-mails:** Courier New 10 pt

### Espaçamento
- **Afiliações (resumo simples):** 1,5
- **Afiliações (expandido/artigo):** Simples

## Campos Obrigatórios no Formulário

- `title` — Título
- `authors` — Autores
- `program` — Afiliações
- `course` — E-mails
- `resumo` — Resumo
- `abstract` — Abstract
- `keywords` — Palavras-chave
- `keywordsEn` — Keywords

## Validação

- [x] Gate por tipo: `perTypeGate`
- [x] Check CPG: `cpg-compliance-check.mjs`

## Referências

- [[Regras UFLA]]
- Templates CPG: `docs/Templates_CPG/`
- [[Tipos de Trabalho]]
