---
aliases: [auditoria, ufla:audit, gates, conformidade]
tags: [ferramenta, auditoria, conformidade]
---

# Auditoria UFLA

> Processo completo de validação de conformidade com o Manual UFLA.

## Comando Principal

```bash
npm run ufla:audit
```

## Etapas da Auditoria

### 1. LINT
```bash
npm run lint
```
- ESLint em `src/` e `tests/`
- 0 erros, 0 warnings

### 2. TYPECHECK
```bash
npx tsc --noEmit          # src + tests
npm run typecheck:scripts  # scripts/ufla-compliance
```

### 3. VERIFY
```bash
npm run verify
```
- `npm test` (1818 testes)
- `npm run build` (tsc + vite)

### 4. REGENERATE
```bash
npx tsx scripts/ufla-compliance/regenerate-official-artifacts.ts
```
- Word COM rendering
- PDF analysis
- OOXML checks
- Snapshot validation

## Gates (13/13)

| Gate | Descrição | Modo |
|------|-----------|------|
| `codeGate` | Testes + lint + build | Sem Word |
| `runExpandedComplianceGate` | 10 categorias | Sem Word |
| `coverageDocxPdfGate` | Tabelas OOXML↔PDF | Com Word |
| `validate-cover-layout` | Capa + aprovação + ficha | Com Word |
| `fullComplianceGate` | Overall | Com Word |
| `perTypeGate` | 15 tipos | Sem Word |
| `perTypePhysicalGate` | Física 15 tipos | Com Word |
| `previewDiffGate` | Preview vs DOCX | Com Word |
| `previewSnapshotGate` | Snapshot paginação | Sem Word |
| `previewPdfReferenceGate` | PDF vs referência | Com Word |
| `formatsCrossGate` | 18 formatos × 20 req | Sem Word |
| `contentPreservationGate` | Imagens/tabelas | Com Word |
| `artifactFreshnessGate` | Source fingerprint | Sem Word |

## Artefatos Gerados

```
artifacts/
├── ufla-compliance/
│   ├── report.md              # Relatório canônico
│   ├── gates.json             # Status dos gates
│   ├── rendered-analysis.json # Análise renderização
│   ├── coverage-docx-pdf.json # Cobertura DOCX→PDF
│   ├── content-preservation.json
│   └── preview-diff/          # Diffs visuais
├── ufla-audit/
│   ├── gates-per-type.json    # Gates por tipo
│   ├── per-type-physical.json # Física por tipo
│   └── manual/                # Fonte normativa
└── lighthouse/
    ├── lighthouse.json        # Relatório Lighthouse
    └── budgets.json           # Orçamentos
```

## Modo CI (sem Word)

```bash
npx tsx scripts/ufla-compliance/ci-checks.ts
```
- 18 formatos × 15 tipos
- Preview + digest + coerência OOXML
- Gates sem Word: `skipped-no-word`

## Source Fingerprint

Todos os artefatos carregam `meta.sourceFingerprint` (sha256 de `src/` + `scripts/ufla-compliance/` + `package.json`).
Validado por `checkArtifactFreshness`.

## Ver também

- [[GitHub Actions]]
- [[Status Atual]]
- [[DECISION-009]]
- [[DECISION-010]]
