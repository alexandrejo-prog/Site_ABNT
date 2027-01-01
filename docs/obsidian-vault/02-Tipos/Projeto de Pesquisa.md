---
aliases: [projeto, projeto de pesquisa, NBR 15287]
tags: [tipo, pesquisa]
---

# Projeto de Pesquisa

> Projeto de pesquisa conforme ABNT NBR 15287:2025.

## Exportador

- `src/export-research-project-docx.ts`

## Estrutura ABCDEF

1. **A — Antecedentes** — Contextualização do problema
2. **B — Benefícios** — Justificativa e relevância
3. **C — Cronograma** — Atividades e prazos
4. **D — Desenvolvimento** — Metodologia
5. **E — Especificações** — Objetivos e resultados esperados
6. **F — Financiamento** — Orçamento e fontes

## Elementos Obrigatórios

1. **Capa** — identificação institucional
2. **Folha de rosto** — título centralizado
3. **Problema** — formulação da questão
4. **Objetivo** — geral e específicos
5. **Justificativa** — relevância da pesquisa
6. **Metodologia** — procedimentos
7. **Cronograma** — atividades e prazos
8. **Referências** — ordem alfabética ABNT

## Diferença vs Monografia

- **Estrutura própria** (ABCDEF)
- **Sem** resumo/abstract pré-textuais
- **Foco** em planejamento, não resultados

## Campos Obrigatórios no Formulário

- `title` — Título
- `subtitle` — Subtítulo (opcional)
- `author` — Autor
- `advisor` — Orientador
- `problem` — Problema
- `objective` — Objetivo
- `justification` — Justificativa
- `methodology` — Metodologia
- `timeline` — Cronograma
- `city` — Cidade
- `year` — Ano

## Validação

- [x] Gate por tipo: `perTypeGate`
- [x] Física PDF: `perTypePhysicalGate`
- [x] Preview diff: `previewDiffGate`

## Referências

- [[Regras ABNT]] NBR 15287:2025
- [[DECISION-010]] — Paginação
- [[Tipos de Trabalho]]
