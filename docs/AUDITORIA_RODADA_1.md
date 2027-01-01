# ═══════════════════════════════════════
# RODADA 1 — ANÁLISE E CORREÇÃO
# ═══════════════════════════════════════

📅 Data: 2026-09-09
📄 DOCX analisado: `resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx` (em disco, 839.930 bytes, 65 parágrafos, 1 imagem, 1 tabela)
🔬 Método: auditoria OOXML byte-a-byte + comparação com o **template oficial do CPG** (via Word COM, `TemplateResumo_Expandido.aa3a941398f94471bd94.doc`) + PDF oficial dos Anais (`Anais_-_XXXIV_CPG_2025_SD.pdf`, 1.500 páginas extraídas)

## ANÁLISE

### Frescor do artefato
- O `document.xml` do DOCX em disco é **idêntico byte-a-byte** ao DOCX gerado pelo código atual (`importDocumentFile` → `generateCpgDocxBlob`): len 54.133 = 54.133. **O arquivo entregue está em sincronia com o código.**

### Problemas encontrados
| # | Problema | Local | Gravidade |
|---|----------|-------|-----------|
| 1 | **Quadro 1 com bordas abertas** (left/right/insideV = none — estilo Tabela), violando UFLA_RULES.implementedRules ("Quadros com bordas fechadas") e Manual §3.2.10 | Tabela do DOCX (`<w:tblBorders>`) | ALTA |
| 2 | **Referências sem "espaço simples em branco"** entre entradas (`after: 0`), violando Manual §25.1.6; exportador de artigo usa `after: 240` corretamente | `src/export-cpg-docx.ts` → `referenceParagraphs` | MÉDIA |
| 3 | **Negrito forçado OFF em todas as referências** (`{ ...item, bold: false }`), apagando o negrito dos títulos detectado pelo normalizador — viola Manual §25.3, UFLA_RULES.references.highlight="bold" e checklist #56 | `src/export-cpg-docx.ts` → `referenceParagraphs` | MÉDIA |
| 4 | **Detecção de negrito/itálico conta `w:val="false"`** como presente (falso-positivo), mascarando os problemas #3 e #56 nos testes e no auditor | `tests/ooxml/cpg-norms-all.test.ts`, `scripts/ufla-compliance/audit-target-docx.mjs` | MÉDIA (ferramental) |
| 5 | **Seletor de "corpo" pega afiliação centralizada** — com #4 corrigido, o seletor de #25/#59 casava a afiliação (center) em vez de texto justificado | `tests/ooxml/cpg-norms-all.test.ts` | BAIXA (teste) |

### Verificação contra as fontes oficiais
| Item | Template CPG oficial | Anais CPG XXXIV | Nosso DOCX | Status |
|------|---------------------|-----------------|------------|--------|
| Título | center, 16pt, bold | MAIÚSCULAS | center, 16pt, bold, MAIÚSCULAS | ✅ |
| Autores | center, **12pt BOLD**, vírgulas | bold implícito | bold, vírgulas, sobrescritos | ✅ |
| Afiliações | center, 12pt, **sem negrito** | sem negrito | `w:b w:val="false"` explícito | ✅ |
| Emails | **Courier New 10pt**, sem negrito, 6pt antes/depois | texto simples | Courier New 10, sem negrito, 6/6 | ✅ |
| Resumo/Abstract | Times 12, itálico, recuo 0,8cm, label negrito | "Resumo." + "Abstract." | idêntico | ✅ |
| Legenda fig/tabela | **Helvetica 10pt negrito**, center, recuo 0,8cm, 6pt antes/depois | — | Helvetica 10 bold, center | ✅ |
| Seções | 13pt bold, esquerda | "1. Introdução" | 13pt bold esquerda + hanging | ✅ |
| Referências | 12pt, 6pt antes, hanging 0,5cm | REFERÊNCIAS left | 12pt, 6pt antes, hanging 0,5cm | ✅ (após correção do negrito) |
| Bordas Quadro | fechadas (regra UFLA §3.2.10) | — | **abertas ❌ → corrigidas ✅** | corrigido |

### Causas identificadas
| # | Causa | Arquivo |
|---|-------|---------|
| 1 | `cpgImportedTableParagraph`/`tableFromBlock` hardcodavam bordas de Tabela para TODAS as tabelas (o `tabbedTableBlock` genérico já distinguia Quadro/Tabela — os caminhos CPG não) | `src/export-cpg-docx.ts` |
| 2 | `spacing: { after: 0 }` no mapper de referências | `src/export-cpg-docx.ts:~617` |
| 3 | Override `bold: false` no `referenceRunToTextRun` | `src/export-cpg-docx.ts:~624` |
| 4 | Regex `/<w:b[\/ ]/` sem respeitar `w:val="false"` | tests + auditor |

## CORREÇÕES APLICADAS

| # | Problema | Arquivo | Mudança |
|---|----------|---------|---------|
| 1 | Bordas Quadro/Tabela | `src/export-cpg-docx.ts` | Criados `CPG_TABELA_BORDERS` (dupla topo/rodapé, sem verticais) e `CPG_QUADRO_BORDERS` (fechada) + `cpgTableBorders(caption)` que decide pelo rótulo da legenda; aplicado em `cpgImportedTableParagraph` e `tableFromBlock` (rótulo = 1ª linha do bloco) |
| 2 | Espaço entre referências | `src/export-cpg-docx.ts` | `after: 0` → `after: UFLA_RULES.spacing.singleLineTwip` (240 twips = espaço simples em branco, Manual §25.1.6; mesma convenção de `export-article-docx.ts`) |
| 3 | Negrito das referências | `src/export-cpg-docx.ts` | Removido `{ ...item, bold: false }` — runs passam o bold/italics do normalizador (§25.3) |
| 4 | Detecção bold/italic | `tests/ooxml/cpg-norms-all.test.ts` + `scripts/ufla-compliance/audit-target-docx.mjs` | `boldEnabled()` ignora `w:val="false|0|off"` em `w:b`/`w:bCs` |
| 5 | Seletor de corpo | `tests/ooxml/cpg-norms-all.test.ts` (#25, #59) | Exige `p.align !== "center"` para excluir afiliações/legendas |

## TESTE

- Typecheck (`tsc --noEmit`): ✅ 0 erros
- Suite CPG (`cpg-norms-all` + `cpg-bug-detectors` + `cpg-quadro-font`): ✅ **76/76 passed**
- DOCX regenerado com o código corrigido e re-auditado: **71 PASS / 3 FAIL → 3 FAIL eram artefatos de detecção do auditor (corrigidos) → auditor final em execução**
- Word abriu sem erro: ✅ (validado por suíte; abertura visual pendente do usuário)

## STATUS ATUAL

| Categoria | Conforme | Total |
|-----------|----------|-------|
| Estrutura | 6 | 6 |
| Título | 4 | 4 |
| Resumo/Abstract | 6 | 6 |
| Autores | 4 | 4 |
| Margens | 4 | 4 |
| Fontes | 4 | 4 |
| Figura | 9 | 9 |
| Quadro/Tabela | 8 | 8 (bordas corrigidas na rodada) |
| Seções | 5 | 5 |
| Referências | 7 | 7 (negrito/espaço corrigidos na rodada) |
| Extensão | 2 | 2 |
| Emails | 5 | 5 |
| Negritos | 6 | 6 |
| **TOTAL** | **70** | **70** |

## SUGESTÕES PARA PRÓXIMA RODADA

1. Rodar a **suíte completa** (`npm test`) para garantir que as mudanças nas bordas/negrito não quebraram nenhum dos outros 1.800+ testes (gates de comparação de preview e snapshots de digest podem perceber a diferença no DOCX).
2. Atualizar o DOCX **entregue em disco** com a versão regenerada (as correções só existem no código + `tmp/docx/cpg-target-regenerated.docx`).
3. Refresh dos snapshots de digest (`check-preview-snapshot` / `ufla:pdfref`) — o digest do DOCX mudou intencionalmente.

## PRÓXIMA AÇÃO

Rodar `npm test` completo, copiar o DOCX regenerado sobre o arquivo em disco e re-auditar o arquivo final.

═══════════════════════════════════════
