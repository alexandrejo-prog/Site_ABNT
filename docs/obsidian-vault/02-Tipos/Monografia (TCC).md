---
aliases: [monografia, TCC, graduação, trabalho de conclusão]
tags: [tipo, graduacao]
---

# Monografia (TCC)

> Trabalho de Conclusão de Curso de graduação.

## Exportador

- `src/export-docx.ts`

## Elementos Obrigatórios

1. **Capa** — identificação institucional, autor, título, local, ano
2. **Folha de rosto** — título centralizado
3. **Resumo** — 150–500 palavras
4. **Abstract** — tradução do resumo
5. **Sumário** — atualizável no Word
6. **Corpo textual** — introdução, desenvolvimento, conclusão
7. **Referências** — ordem alfabética ABNT

## Elementos Opcionais

- Ficha catalográfica (recomendada)
- Folha de aprovação (recomendada)
- Indicadores de impacto

## Diferença vs Dissertação/Tese

- **Sem** ficha catalográfica obrigatória
- **Sem** folha de aprovação obrigatória
- **Sem** indicadores de impacto

## Campos Obrigatórios no Formulário

- `title` — Título
- `subtitle` — Subtítulo (opcional)
- `author` — Autor
- `course` — Curso
- `city` — Cidade
- `year` — Ano
- `resumo` — Resumo
- `abstract` — Abstract
- `keywords` — Palavras-chave
- `keywordsEn` — Keywords

## Validação

- [x] Gate por tipo: `perTypeGate`
- [x] Física PDF: `perTypePhysicalGate`
- [x] Preview diff: `previewDiffGate`
- [x] Snapshot: `previewSnapshotGate`

## Referências

- [[Regras UFLA]] §3.1
- [[DECISION-010]] — Paginação
- [[Tipos de Trabalho]]
