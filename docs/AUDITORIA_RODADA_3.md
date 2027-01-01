# ═══════════════════════════════════════
# RODADA 3 — VALIDAÇÃO VISUAL E E2E REAL
# ═══════════════════════════════════════

📅 Data: 2026-09-10
📄 DOCX: `resumo-expandido-cpg-ufla-4-a-6-paginas-a-lavagem-do-ouro-e-a-lavagem-da-memoria.docx` (regenerado nesta rodada — agora espelha exatamente o fluxo do app)

## O QUE FOI CONSTRUÍDO NESTA RODADA

| # | Entrega | Arquivo | Status |
|---|---------|---------|--------|
| 1 | **Validação visual automatizada** (Tarefa 1) | `scripts/ufla-compliance/validate-visual-cpg.ts` | ✅ 14/14 PASS |
| 2 | **E2E real do app** (Tarefa 2) | `tests/e2e/app-full-flow.spec.ts` | ✅ PASS |
| 3 | **Gate permanente do arquivo entregue** (Tarefa 3) | `tests/ufla-compliance/target-docx-gate.test.ts` | ✅ PASS (controle negativo provado) |
| 4 | **Trava anti-regressão Quadro/Tabela** (Tarefa 4) | `tests/ooxml/cpg-quadro-tabela-bordas.test.ts` | ✅ 6/6 PASS |

### 1. Validação visual (`validate-visual-cpg.ts`)
Pipeline sem mock: DOCX → **Word COM** → PDF → pdfjs + `@napi-rs/canvas` → PNG (screenshots em `tmp/visual/page-N.png`) → 14 verificações com **evidência geométrica/de pixels**, não apenas OOXML:
- centralização por assimetria de margens (≤ 5 pt);
- **negrito por identidade de subconjunto de fonte** (Word embute uma face por variante — descoberta chave da calibração: métricas de tinta/espessura de traço NÃO separam negrito de regular na resolução renderizável);
- itálico por face dedicada do rótulo;
- bordas por **varredura de linhas de pixels** (run-length) nas bandas y do PDF: Quadro com laterais em x≈85 pt, Tabela sem laterais;
- espaçamento de referências por gaps geométricos entre blocos.
Modo fixture (sintético com Quadro + Tabela + FIGURA) e modo alvo (DOCX entregue). Falha (exit 1) se qualquer item não passar.

### 2. E2E real (`npm run e2e` → Playwright + `vite preview` de produção)
Importa o DOCX original pelo `<input type="file">` real → seleciona o modelo CPG → valida campos preenchidos pela detecção → clica "Gerar DOCX editável" → captura o **download real do navegador** → valida: nome EXATO do arquivo entregue, zip válido, > 500 KB (imagem embutida), e — asserção mais forte — **`document.xml` do download IDÊNTICO ao do arquivo entregue** (exportação determinística), o que transfere para o download as 74 verificações OOXML + gate visual. Por fim renderiza o baixado via Word COM → PDF (`tmp/e2e/e2e-download.pdf`) com screenshots da UI (`tmp/e2e/e2e-N-*.png`).

### 3. Gate permanente (na suíte: `npx vitest run`)
Regenera pelo caminho de produção (import → normalização do app → `generateCpgDocxBlob`) e compara o digest SHA-256 do `document.xml` com o arquivo em disco. Desatualizado ⇒ **o build/teste falha**, com o comando de auto-cura na mensagem. Controle negativo executado: DOCX adulterado ⇒ gate FALHA; restaurado ⇒ PASSA.

### 4. Trava anti-regressão (vitest OOXML)
Fixture sintética com Quadro e Tabela no mesmo documento: exige bordas fechadas no Quadro (sem `w:left/right/insideV = none`), abertas na Tabela, mais formatação da legenda. 6 testes.

## 💥 BUG REAL DESCOBERTO PELO E2E (e corrigido)

A asserção de identidade do `document.xml` falhou na primeira execução — o download do navegador tinha um parágrafo a **menos** que o arquivo entregue: a linha **"Emails: …"** desaparecia no app real.

**Causa-raiz (cadeia completa):**
1. `field-detector.ts` varria o texto **inteiro** com aliases de tipos de produção sem borda de palavra: o alias `"aplicacao"` do tipo `software_aplicativo_ufla` casava com **"APLICACAO DIDATICA"** na prosa do resumo ("o estudo não relata uma aplicação didática já realizada"); `"manuscrito"` casava com o título de referência de Marx.
2. Com `workType = software_aplicativo_ufla`, `normalizeFieldsForSelectedModel` caía no ramo de coleção UFLA → `removeCourseField` → **e-mails dos autores destruídos na importação**.
3. A linha 1264 (`cpgResult.fields.workType = fields.workType || …`) deixava o falso positivo **sobrescrever** a estrutura CPG detectada.
4. O gate/regen antigos mascaravam o bug: passavam os campos crus da importação ao exportador, ignorando a normalização que a UI executa (`updateWorkType` → normalizador).

**Correções:**
| # | Arquivo | Mudança |
|---|---------|---------|
| 1 | `src/field-detector.ts` | Documento com estrutura CPG (abstract/keywords antes do resumo, ou intro numerada + marcadores de autor ¹²³) **nunca** é reclassificado por aliases que só aparecem em prosa/referências do corpo |
| 2 | `scripts/ufla-compliance/regen-target-docx.mjs` | Espelha o fluxo do app: `normalizeFieldsForSelectedModel` com o modelo CPG (e-mails do campo `course` normalizados para `; `) |
| 3 | `tests/ufla-compliance/target-docx-gate.test.ts` | Mesmo espelhamento do fluxo do app no gate |

**Prova:** `importDocumentFile(original)` agora detecta `workType=""` com `course` preservado; após selecionar CPG, e-mails viram `alexandre@ufla.br; raphael.ferreira4@estudante.ufla.br; laiseribeiro@ufla.br; antoniojunior@ufla.br` — exatamente o que o app importa hoje.

## TESTE

### DOCX regenerado: ✅ (com o fluxo do app; backup `.bak-rodada3`)
### Leitura do DOCX (auditor OOXML): ✅ 74/74 PASS
### Word abriu sem erro: ✅ (renders COM nos 3 pipelines: visual, E2E, gates de layout)
### Suíte completa: ✅ **391/391** (36 arquivos)
### `npm run ufla:audit`: ✅ **13/13 gates passed** (auto-cura re-renderizou Word COM e atualizou fingerprints)
### Typecheck (app + scripts): ✅

## VALIDAÇÃO VISUAL (SCREENSHOT — evidência em `tmp/visual/page-N.png`)

| # | Item | Status |
|---|------|--------|
| 1 | Título centralizado (≤5 pt de assimetria) | ✅ |
| 2 | Autores em negrito (face bold do título compartilhada) | ✅ |
| 3 | Afiliações NÃO em negrito (face regular do corpo) | ✅ |
| 4 | Emails NÃO em negrito (face própria, Courier) | ✅ |
| 5 | Abstract em itálico (face italic dedicada) | ✅ |
| 6 | Keywords em itálico | ✅ |
| 7 | Resumo em itálico | ✅ |
| 8 | Palavras-chave em itálico | ✅ |
| 9 | Legenda FIGURA em Helvetica 10pt | ✅ |
| 10 | Legenda QUADRO em Helvetica 10pt | ✅ |
| 11 | Borda QUADRO fechada (pixels: laterais em x≈85 pt) | ✅ |
| 12 | Borda TABELA aberta (pixels: zero linhas laterais) | ✅ |
| 13 | Referências com espaço em branco (gaps 22–40 pt) | ✅ |
| 14 | Títulos em negrito nas referências (face bold do título na 1ª ref) | ✅ |

## E2E REAL DO APP (evidência em `tmp/e2e/`)

- [x] App abre (build de produção, porta 4173)
- [x] Importa arquivo (input real, DOCX original)
- [x] Preenche campos (título, autor, afiliação, abstract detectados)
- [x] Gera DOCX (botão real, validação do app)
- [x] Baixa DOCX (nome exato; 839.903 bytes; zip válido)
- [x] Abre no Word (COM → PDF 291.663 bytes) + **document.xml idêntico ao entregue** (digest `4f5a1088…`)

## GATE PERMANENTE

- [x] DOCX em disco sincronizado (digest == regeneração pelo código atual)
- [x] Build bloqueia se desatualizado (vitest falha com instrução de auto-cura)
- [x] Controle negativo provado (adulteração ⇒ FALHA; restauração ⇒ PASSA)

## TRAVA ANTI-REGRESSÃO

- [x] Quadro com bordas fechadas
- [x] Tabela com bordas abertas
- [x] Formatação consistente (6 testes OOXML)

## STATUS

**[x] PARAR** — as 4 tarefas estão implementadas, automatizadas e verdes; o critério do loop (validação visual + E2E real + gate + trava) foi atingido. Nenhuma divergência visual ou de conteúdo pendente conhecida.

═══════════════════════════════════════
