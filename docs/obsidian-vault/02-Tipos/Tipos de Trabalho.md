---
aliases: [tipos, tipos de trabalho, formatos]
tags: [tipo, trabalho]
---

# Tipos de Trabalho

> Todos os tipos suportados pelo Site_ABNT.

## Padrão (UFLA)

| Tipo | Exportador | Elementos Obrigatórios |
|------|-----------|----------------------|
| [[Dissertação]] | export-docx.ts | Capa, folha de rosto, ficha, aprovação, indicadores, resumo, abstract, sumário, referências |
| [[Tese]] | export-docx.ts | Capa, folha de rosto, ficha, aprovação, indicadores, resumo, abstract, sumário, referências |
| [[Monografia (TCC)]] | export-docx.ts | Capa, folha de rosto, resumo, abstract, sumário, referências |
| [[Artigo Científico]] | export-article-docx.ts | Título centralizado, autor centralizado, resumo, abstract, referências |
| [[Resumo CPG]] | export-cpg-docx.ts | Título, autores, resumo, abstract, desenvolvimento, referências |
| [[Projeto de Pesquisa]] | export-research-project-docx.ts | Estrutura ABNT NBR 15287:2025 |

## Rascunhos Editáveis

- Monografia editável
- Dissertação editável
- Tese editável

## Coleção Produção Acadêmica (8 formatos)

1. Artigo científico
2. Patente
3. Revisão sistemática e aprofundada da literatura
4. Estudo de caso ou casos múltiplos
5. Desenvolvimento de software e aplicativos
6. Cultivar
7. Relatório de estágio
8. Proposta de intervenção

## Validação por Tipo

Cada tipo tem `requiredFields` próprios verificados no [[Auditoria UFLA]].
O gate `perTypeGate` valida 15/15 tipos (4 padrão + 3 drafts + 8 Coleção).

## Ver também

- [[Regras UFLA]]
- [[Exportadores]]
