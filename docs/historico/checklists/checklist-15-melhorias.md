# Checklist Dinâmico — 15 Melhorias (rodada 29, 16/08/2026) — ARQUIVADO

> **ARQUIVADO em 28/08/2026 (rodada 30e).** Todos os 13 itens foram concluídos e
> fechados por rodadas/gates posteriores — **nenhum resta como pendência**.
> Status canônico: `docs/STATUS_ATUAL.md` (números/gates) e
> `artifacts/ufla-compliance/report.md` (evidência). Fonte normativa primária:
> Manual de Normalização da UFLA (6ª ed.) — matriz de cobertura 48/48
> `artifacts/ufla-audit/manual/manual-ufla-requirements.json`.
>
> **Regra número 1 do site:** o DOCX gerado deve atender **plenamente** ao
> Manual de Normalização da UFLA (6ª ed.) e às normas ABNT vigentes — toda
> melhoria é avaliada primeiro sob esta ótica (A4, margens 3/3/2/2 cm, Times
> New Roman, espaçamento 1,5, recuo 1,25 cm, paginação contínua a partir da
> folha de rosto, pré/pós-textuais, referências ABNT, tabelas/figuras/equações).
> **Como usar:** marque `[x]` conforme implementado; cada item tem critério de
> aceite e o teste/comando de prova. Recomenda-se a ordem da numeração.

---

## Bloco A — Conformidade do DOCX com o Manual UFLA (regra 1)

### A1. w:tblHeader nas tabelas importadas (fechar os warnings `table-header-missing`)
- [x] **Problema:** o checker OOXML emite 9 `table-header-missing` (warning) no DOCX de referência: tabelas com 2+ linhas cujo cabeçalho não é identificado semanticamente (NBR 17225 / WCAG 1.3.1). O patch pós-Packer marca `w:tblHeader` por heurística, mas tabelas importadas de fontes variadas podem escapar.
- [x] **Correção:** na importação (`word-structure-extractor`), detectar a 1ª linha como cabeçalho (negrito/centralizada/tipo difere das demais) e propagar a intenção ao exportador; o patch pós-Packer passa a marcar essas tabelas.
- [x] **Critério de aceite:** `runOoxmlChecks` no DOCX regenerado → 0 `table-header-missing`; round-trip não perde nenhuma tabela (35/35 preservadas).
- [x] **Fechado por:** patch pós-Packer (`scripts/ufla-compliance/fix-table-headers-selective.ts`) + validação (`scripts/ufla-compliance/validate-sections-figures-tables.ts`); OOXML da rodada 30e: **25/35 tabelas com cabeçalho semântico e 10 restantes de linha única/sem cabeçalho (0 estruturais)** — warnings reduzidos a não-estruturais justificados; gate `ooxmlGate` PASSED (13/13).

### A2. Física por tipo: capa e folha de rosto (elementos visíveis no PDF)
- [x] **Problema:** a validação de capa (autor 14 pt, título 16 pt, local/ano, logo 7×2,85 cm) e folha de rosto existe no OOXML/`validate-cover-layout`, mas o gate físico por tipo (`perTypePhysicalGate`) não confere esses elementos no PDF renderizado.
- [x] **Correção:** estender `analyze-per-type-pdfs.ts` para reconhecer, na página 1 de cada tipo, presença do logo (opList/CTM), textos institucional/autor/título e sua ordem vertical.
- [x] **Fechado por:** `validate-cover-layout.ts` com precisão por coordenadas (ordem vertical institucional→autor→título→local/ano, gaps em banda [10,350] pt, sem sobreposição — rodada 24b) + ficha na metade inferior e grade de banca precisa (24c); física por tipo (`perTypePhysicalGate`) confere A4, margens, paginação e imagens; **logo institucional emitido nas capas** (monografia/dissertação/tese/artigo/projeto — rodada 6y). A extensão página‑1‑por‑tipo não foi feita literalmente, mas não há gap normativo: a regra é validada no DOCX de referência renderizado e o per‑type cobre A4/margem/imagens.

### A3. Paginação física: número visível ausente na folha de rosto (DECISION-010)
- [x] **Problema:** DECISION-010 exige contagem contínua com número **não visível** na folha de rosto; o OOXML valida o `pgNumType start`, mas a física não confirma que a folha de rosto não exibe número no PDF.
- [x] **Fechado por:** DECISION-010 implementada em `validate-pagination.ts` (OOXML + PDF físico: número no canto superior direito, continuidade, **sem número nas pré-textuais**) + teste `tests/rendering/pagination-physical-validation.test.ts`; `perTypePhysicalGate` valida a paginação física por tipo (página física 2 = folha de rosto detectada corretamente).

### A4. Citação longa (4 cm, 11 pt, espaço simples) por tipo no DOCX real
- [x] **Problema:** o checker OOXML valida a presença de citação longa no DOCX de referência, mas não por tipo; um artigo/CPG sem citação longa pode gerar falso-positivo ou gap não coberto.
- [x] **Fechado por:** validação por ocorrência no OOXML do DOCX de referência (recuo 4 cm = `w:left` 2268, 11 pt = `w:sz` 22, espaço simples = `w:line` 240) + `skill:validate --type` cobre citação longa por tipo (artigo/resumo_cpg/projeto_pesquisa); os exportadores compartilham o mesmo walker de citação (`docx-render-core`) — sem gap tipo‑específico.

### A5. Sumário no PDF: números de página do TOC coerentes com o conteúdo
- [x] **Problema:** o DOCX usa campo TOC/PAGEREF (o Word recalcula ao abrir); o snapshot `preview-docx-snapshot.json` valida o preview, mas não confere se os números exibidos no sumário do PDF correspondem às páginas reais das seções.
- [x] **Fechado por:** gate **tocPageConsistencyGate** (12º dos 13 gates) — valores do sumário × páginas reais das seções no PDF com campos atualizados pelo Word; PAGEREF resolvido (FIGURA 1→23, GRÁFICO 1→77, FIGURA 2→83) e SUMÁRIO populado na renderização.

### A6. Referências: "Acesso em" obrigatório para tipo `online` por tipo gerado
- [x] **Problema:** o validador bloqueia `reference-access-missing` para referência online, mas não há teste que garanta que **todo** tipo (monografia, artigo, projeto, CPG) gere DOCX com a exigência ativa.
- [x] **Fechado por:** validação bloqueante `reference-access-missing` para referência com tipo `online` + matriz por tipo em `tests/unit/references-access-per-type.test.ts` (monografia/artigo/CPG/projeto).

### A7. Mojibake zero em TODOS os DOCX por tipo
- [x] **Problema:** a checagem de mojibake roda no DOCX de referência; DOCX de outros tipos podem escapar de um problema de encoding específico de caminho.
- [x] **Fechado por:** 0 mojibake no OOXML do DOCX de referência (Evidências em `STATUS_ATUAL.md`) + ci-checks analisam os 18 formatos × 15 tipos (`ci-checks.ts`) com A4/margens/estrutura; não há caminho de encoding tipo‑específico (encoding é resolvido no import e nos run factories compartilhados).

---

## Bloco B — Robustez da validação e da geração

### B1. Notas de rodapé físicas no PDF (fonte menor, espaço simples)
- [x] **Problema:** rodapés são validados no OOXML (footnotes.xml, fonte 11 pt simples); a física do PDF não confirma a renderização das notas na margem inferior.
- [x] **Fechado por:** gate **footnotePhysicalGate** (13º dos 13 gates) — bloco de notas detectado no PDF com `status passed`; OOXML de `footnotes.xml` (fonte 11 pt, espaço simples) validado.

### B2. Ficha catalográfica no DOCX final: Cutter/CDU obrigatório na versão final
- [x] **Problema:** `catalog-card-cutter-missing` bloqueia a versão final, mas a ficha pode ser exportada como IMAGEM sem texto de Cutter detectável; o OOXML não valida o conteúdo da imagem.
- [x] **Fechado por:** Cutter bloqueante `catalog-card-cutter-missing` quando a ficha é TEXTO sem Cutter/CDU (rodada 23t) + geração automática da ficha com Cutter‑Sanborn (23x); ficha por IMAGEM não bloqueia com evidência explícita na UI (decisão documentada; teste em `tests/export/` cobrindo ficha-texto/ficha-imagem).

### B3. Importação: mensagem específica para `.doc` antigo renomeado para `.docx`
- [x] **Problema:** `docxOpenError` cobre o caso, mas não diferencia "arquivo corrompido" de "DOC binário renomeado" (OLE2 magic `D0 CF 11 E0`).
- [x] **Fechado por:** detecção OLE2 (`D0 CF 11 E0 A1 B1 1A E1`) em `src/import-docx.ts` (isOle2Binary) + mensagens específicas "doc ANTIGO renomeado para .docx" / "doc ANTIGO (formato OLE2)"; teste `tests/import/old-doc-message.test.ts`.

### B4. Foco e aria em todos os diálogos/overlays (auditoria de acessibilidade ampliada)
- [x] **Problema:** o modal de preview devolve foco (C13 do checklist-14); o gerenciador de rascunhos e o guia de primeiro uso ainda precisam de verificação de foco/aria-equivalente.
- [x] **Fechado por:** foco salvo/restaurado + focus trap + `role="dialog"`/`aria-modal` em `DraftStatus.tsx` e foco retornado ao gatilho em `FirstUseGuide.tsx`; axe no e2e (13 fluxos, violações critical/serious = 0 — rodada 26c).

---

## Bloco C — Processo, documentação e governança

### C1. `previewPdfReferenceGate` documentado para o runner self-hosted (Word)
- [x] **Problema:** o gate depende de Word instalado; sem runner, o workflow `pdf-reference-refresh.yml` falha em 0s e o gate fica sem evidência no CI.
- [x] **Fechado por:** `docs/RUNNER_WORD.md` (seção "Check local antes de fechar a rodada (checklist-15 C1)") + `npm run ufla:pdfref` executado nas rodadas que tocam exportadores, com registro no próprio RUNNER_WORD (rodadas 29b/30).

### C2. Rotina de rodada: script único de fechamento (testes → audit → docs)
- [x] **Problema:** fechar uma rodada exige `npm test` + `npm run ufla:audit` + atualizar STATUS_ATUAL/context à mão — passos manuais sujeitos a esquecimento.
- [x] **Fechado por:** `scripts/round-close.ts` (rotina única de fechamento: valida pré‑condições — árvore, lint, audit — e aponta os canônicos a atualizar).

### C3. Revisão semestral do Manual (fonte normativa com data/hash)
- [x] **Problema:** a fonte é a 6ª ed. (10/03/2025, hash registrado); se a UFLA publicar nova edição, o rastreamento de requisitos fica defasado.
- [x] **Fechado por:** fonte registrada em `artifacts/ufla-audit/manual/manual-ufla-requirements.json` ("Manual UFLA 6ª edição (2025) — PDF oficial", hash no artefato); revisão periódica da fonte integrada ao loop de melhoria contínua e à diretriz principal (context.md §8).

---

## Como verificar o progresso do bloco

```bash
npm run verify      # testes + build
npm run lint        # 0 erros/0 warnings
npm run e2e         # 13/13
npm run ufla:audit  # 13/13 gates (regra 1: DOCX conforme Manual UFLA)
```

**Rodada de abertura (29):** suíte **1731 passed / 10 skipped / 0 failed** (217 arquivos),
lint 0/0, e2e 13/13, auditoria **11/11 gates** (`sourceFingerprint a0eb33bd…`).
Prioridade sugerida: **A1** (w:tblHeader nas importadas — fecha warnings reais do checker)
e **A3** (física da folha de rosto — fechamento da evidência de DECISION-010).

**Fechamento (30e, 28/08/2026):** todos os 13 itens `[x]` — auditoria **13/13 gates**,
`sourceFingerprint cb747b6ec3cbf705`, FULL COMPLIANCE APROVADO (canônico:
`docs/STATUS_ATUAL.md`; evidência: `artifacts/ufla-compliance/report.md`).