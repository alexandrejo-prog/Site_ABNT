# 013 — Auditoria profunda para conformidade 100% (dissertação primeiro, depois CPG)

- **Data:** 2026-10-11
- **Escopo:** dissertação/tese (geração) e resumo expandido CPG; validador
  `skills/ufla-docx-compliance` incluído.
- **Resultado:** `normalized-dissertacao.docx` → **APROVADO (70 ✅ / 0 ❌ / 9 🔍 não
  verificados)**; suites CPG `cpg-norms-all`, `cpg-bug-detectors`,
  `cpg-quadro-tabela-bordas`, `cpg-quadro-font` → **82/82**;
  `tests/import` → **147/147**.

## Problemas reais encontrados e corrigidos (produto)

1. **Avisos internos de importação vazavam para o DOCX final** (`layoutWarning`:
   "Ficha catalográfica detectada no arquivo importado…", "Quadro/tabela
   reconstruído semanticamente…"). Removidos da exportação: são orientação de
   edição do rascunho, não conteúdo acadêmico (NBR 14724 §5.1 — o trabalho só
   contém elemento próprio).
2. **Capa sem logomarca em Node** (`npm run ufla:audit`, `vitest`, `tsx`): o logo
   só existia em browser. `loadDefaultLogoAsset` agora lê
   `public/assets/ufla-logo.jpeg` do disco (via `process.cwd()` + caminho do
   módulo), preservando 7 cm × 2,85 cm (Manual UFLA §3.1.1.1, a).
3. **Imagens distorcidas**: com `width`/`height` ausentes, o exportador caía em
   420×260 (paisagem), violando §3.2.9 ("inserida mantendo a proporção
   original"). Novo `src/image-size.ts` lê PNG/JPEG/GIF dos próprios bytes e
   limita a 15 cm de largura preservando a proporção (usado em
   `importedImageParagraph` e `cpgImportedImageParagraph`).
4. **Imagens importadas nunca apareciam no CPG**: `splitCpgReferences` descartava
   os blocos `importedImage`, e `cpgFullChildren` não repassava `importedImages`
   a `blockToParagraph`. Os marcadores sumiam do documento (perda silenciosa de
   conteúdo). Agora a legenda sai ACIMA, imagem centralizada e fonte ABAIXO
   (modelo CPG), com `w:line="240"` no parágrafo da imagem.
5. **Colunas de tabelas tabuladas não centralizadas no CPG** e fonte da tabela em
   Times: `tabbedTableBlock` ganhou `cellAlignment`/`sourceAlignment`/
   `sourceFont`; o CPG passa centralizado + Helvetica 10 pt.
6. **`hasText` quebrava com `source` undefined** em imagem importada (crash em
   produção, não só em teste).
7. **Ordem de autores do CPG**: o formulário grava "Autor¹, Autor²"; o template
   exige "Autor¹; Autor²". A conversão só ocorre quando **todos** os segmentos
   terminam em marcador de nota (¹²³⁴…/dígito) — assim "SILVA, JOAO" (ABNT) e
   "Ana, Bruno" passam intactos.
8. **Detecção de relatório de qualificação**: segue a formatação da
   dissertação/tese (Manual UFLA §3.1.2.1.1), então recebe esse tipo. O grau vem
   da frase de natureza ("título de Mestre/Doutor"), nunca de "Tese (Doutorado…)"
   citada nas referências de terceiros; o mesmo vale para "TESE" no corpo de uma
   dissertação. `normalizeWorkType` também aceita rótulos livres
   ("Relatório de Qualificação (Mestrado)" → `dissertacao`).
9. **DOCX salvo em branco importável**: zero texto/imagens/tabelas agora é erro
   orientativo (`EmptyDocumentError`, imune ao `catch` geral da extração).

## Falsos positivos do validador corrigidos

1. **Folha de rosto**: `hasAdvisor`/`hasCourse`/`hasProgram` comparavam
   `/^ORIENTADOR\(A\):/` contra texto com caixa mista ("Orientador(a): Profª
   Dra…"). Agora a comparação é ignorante a caixa e acento, e o programa citado
   na própria natureza ("…exigências do Programa de Pós-Graduação…") satisfaz o
   requisito do Manual §3.1.2.1.1.
2. **Legenda de tabela**: exigia travessão ("Quadro 1 - …"). O Manual não exige
   hífen — "Quadro 1 Plano de implementação…" é legenda válida.
3. **`hasLogo`**: casava a palavra "ufla" em qualquer lugar do documento (a capa
   sempre tem "UNIVERSIDADE FEDERAL DE LAVRAS"). Agora exige desenho real na
   capa/cabeçalho.
4. **Seção de referências**: o limite era o **primeiro** apêndice do arquivo —
   se o corpo cita "APÊNDICE B – QUESTIONÁRIO" (texto normativo anexado) ou o
   documento traz apêndices antes das referências, a fatia ia até o fim do
   arquivo e a ordem alfabética reprovasha sem motivo. Agora o limite é o
   **próximo** apêndice/anexo **depois** do heading REFERÊNCIAS.

## Decisões de teste

- Testes de documento (`#27`, `#33`, `#38`–`#45`, `#68`) que dependiam de um
  "Quadro 1"/imagem retrato inexistente no docx real ("A lavagem do ouro…", cuja
  única imagem é um PNG 1×1) agora usam fixtures sintéticos gerados no próprio
  teste (`getQuadroFixtureData`/`getPortraitFiguraData`), com asserção não
  vazia (`expect(extentMatch).toBeTruthy()`). O docx real continua cobrindo
  figuras/tabelas importadas (`#41`, `#42`, `#69`, `#70`).
- `tests/import/qualification-report-detection.test.ts` (não rastreado antes)
  agora passa e protege a regra 8.

## Evidências

- `tmp/relatorio-dissertacao-v4.md` — validador APROVADO.
- `artifacts/ufla-compliance/normalized-dissertacao.docx` regenerado com logo
  real (24 imagens, 35 tabelas, 138 referências na seção).

## Fase de renderização física (Word COM + PDF) — achados e correções

1. **Paginação em páginas PAISAGEM era invalidada por falso positivo.**
   `validate-pagination` assumia A4 retrato (841,92 pt) para TODAS as folhas; o
   trabalho traz 54 seções (27 paisagens com os Quadros largos, permitidos pelo
   Manual UFLA) e nelas o número sai da "zona do cabeçalho" calculada. A
   geometria passou a ser lida por página (`page.getViewport`). Com isso a
   numeração é confirmada **contínua em 255 folhas** (folha física 18 = número
   13, `pgNumType start=13`).
2. **Sumário com números defasados em 3 páginas.** A renderização atualizava os
   campos do Word UMA vez; atualizar o TOC muda o próprio comprimento do
   sumário e desloca as páginas seguintes. `render-docx-to-pdf.ps1` e
   `validate-word-worker.ps1` agora repetem atualização + repaginação até o
   total de páginas estabilizar (máx. 5 passadas).
3. **Invariante do GATE do DOCX CPG entregue** exigia bordas fechadas em
   QUALQUER tabela, mas o documento traz "Tabela 1" (aberta lateralmente, traço
   duplo em topo/rodapé — NBR 14724 §5.3). O invariante passou a ser dirigido
   pela legenda (Tabela → aberta; Quadro → fechada).

4. **Referências do CPG divergiam das da dissertação.** O bloco de referências
   do exportador CPG usava `after: 0`, enquanto `buildReferences` da dissertação
   usa `w:line=240` + `w:after=240` (12 pt entre referências) — invariante do
   GATE reprovava. Alinhado ao padrão unificado do projeto
   (`export-cpg-docx.ts` → `spacing: { before: SIX_PT, after: SINGLE_LINE, line: SINGLE_LINE }`).

## Determinismo e infraestrutura do pipeline (fase final)

5. **Geração do DOCX era NÃO determinística (duas fontes).**
   (a) `listBookmarkNumericId` (`src/export-docx.ts`) era um contador de módulo
   nunca zerado: a primeira geração do processo usava `w:id` 1..N e a seguinte
   continuava N+1..2N. Correção: `resetListBookmarkNumericId()` chamado no
   início de `createDocxDocument` (mesmo padrão do `clearXrefRegistry()`).
   (b) A lib `docx` **sorteia o nome de cada `word/media/*`** a cada geração
   (ex.: `media/6llmgd4d5zyeu-cvwr-fw.png` vs `media/ndnmkjqsizwakcw7mwbot.png`),
   mudando `document.xml.rels` e as entries do ZIP — qualquer DOCX com imagem
   (logo) ficava com digest instável. `docxDigestFor` agora endereça mídia
   pelo **conteúdo** (sha1 → `media-<hash>.<ext>`, refs em todos os `.rels`
   substituídas), excluindo entries de diretório (`word/media/`), que senão
   geravam chave vazia e corrompiam a substituição. Resultado: **6/6 templates
   com digest determinístico** (antes só artigo/CPG, que não têm imagem).
6. **Comparação visual preview↔DOCX quebrava com páginas que contêm IMAGEM.**
   O `NodeCanvasFactory` interno do pdfjs-dist importa o pacote `canvas`
   (node-canvas), que não estava instalado: `canvas.createCanvas` lançava
   "Cannot read properties of undefined" nos 4 templates com logo (monografia,
   dissertação, tese, projeto) — só artigo/CPG (sem imagem) passavam.
   Tentativa de alias `canvas→@napi-rs/canvas` causou **access violation
   (0xC0000005)** — duas bibliotecas nativas no mesmo processo. Solução final:
   instalar o **node-canvas real** como devDependency e migrar os 3 scripts que
   usavam `@napi-rs/canvas` (`compare-preview-docx`, `compare-with-template`,
   `validate-visual-cpg`: `encode("png")` → `toBuffer("image/png")`), removendo
   `@napi-rs/canvas`. **6/6 templates PASSED** (similaridade 0.92–1.0).
7. **Conciliação DOCX→PDF reprovava 34/35 tabelas.** O matcher de
   `coverage-docx-pdf` só aceitava páginas com região de tabela detectada na
   análise física; a tabela #20 (item de questionário do apêndice, **sem
   bordas**) renderiza como texto corrido e a folha não é marcada. Fallback:
   se nenhum passo casar, casa por CONTEÚDO em qualquer folha. Agora **35/35**.
8. **`typecheck:scripts` tinha 2 erros pré-existentes**: `status: string` vs
   `ImportedTableStatus` em `generate-cpg-fixture.ts` (anotação `ImportedTable[]`)
   e `TextItem` inexistente nos tipos do `pdfjs-dist/legacy/.../pdf.mjs`
   (interface local mínima, padrão já usado em `validate-visual-cpg.ts`).
9. **Dois testes de round-trip vivo estouravam o timeout de 5 s** de forma
   intermitente sob carga paralela (`images-preservation`,
   `heading-reconstruction` — cada teste refaz import+export do baseline de
   272 páginas, sem cache). Timeout explícito de 30 s nos 6 testes
   (`ROUND_TRIP_TIMEOUT`), eliminando a flakidade nas duas últimas suítes
   completas.

## Achado aberto (prioritário, fora do escopo desta rodada)

**IDs de estilo com acentos quebram round-trip no Word.** O `docx` gera
`w:styleId` com acentos ("TítulodeseçãoprimáriaUFLA"); ao SALVAR o documento, o
Word remove os caracteres acentuados ("TtulodeseoprimriaUFLA"). Consequências:
extratores que casam `w:pStyle w:val="Heading1"` não acham títulos no DOCX
salvo; o sumário ganha entradas pré-textuais; e o arquivo entregue muda de
identidade conforme quem o salva. Correção prevista: `w:styleId` ASCII
("UFLATituloSecaoPrimaria") mantendo `w:name` legível em português — mexe em
`src/docx-styles.ts` e em todos os pontos que referenciam o styleId.

Efeito colateral já observado e medido: enquanto o DOCX não for salvo pelo
Word, o checker A5 (`toc-page-consistency`) aponta UMA entrada com defasagem de
3 páginas ("SERVIÇO PÚBLICO FEDERAL": TOC=240 vs. real 243, física 248) — as
outras 12 conferem.
