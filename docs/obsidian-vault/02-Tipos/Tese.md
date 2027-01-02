---
aliases: [tese, doutorado]
tags: [tipo, pos-graduacao]
---

# Tese

> Trabalho de conclusão de curso de doutorado.

## Exportador

- `src/export-docx.ts`

## Elementos Obrigatórios

1. **Capa** — identificação institucional, autor, título, local, ano
2. **Folha de rosto** — título centralizado
3. **Ficha catalográfica** — verso da folha de rosto
4. **Folha de aprovação** — grade de banca
5. **Indicadores de impacto** — opcional
6. **Resumo** — 150–500 palavras
7. **Abstract** — tradução do resumo
8. **Sumário** — atualizável no Word
9. **Corpo textual** — introdução, desenvolvimento, conclusão
10. **Referências** — ordem alfabética ABNT

## Elementos Proibidos

- Nenhum

## Diferença vs Dissertação

- **Programa:** Doutorado (não Mestrado)
- **Natureza:** "tese apresentada..." (não "dissertação")
- **Exigências:** Geralmente mais rigorosas

## Campos Obrigatórios no Formulário

- `title` — Título
- `subtitle` — Subtítulo (opcional)
- `author` — Autor
- `advisor` — Orientador
- `coadvisor` — Coorientador (opcional)
- `program` — Programa de pós-graduação (Doutorado)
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
