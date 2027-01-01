# Relatório Final — Dissertação por Artigos (Manual UFLA)

> **Rodada:** 2026-10-24 · **Branch:** `main`
> **Canônico:** `docs/STATUS_ATUAL.md` · **Decisão:** [014-dissertacao-por-artigos.md](decisions/014-dissertacao-por-artigos.md)
> Os números abaixo são a evidência DESTA rodada (números/canônico vivem em `docs/STATUS_ATUAL.md`).

## 1. O que foi pedido

Configurar o site para gerar DOCX de **dissertação por artigos** conforme o
Manual de Normalização da UFLA (6ª ed.), com escolha de escopo do usuário:
**variante do tipo dissertação** (reutiliza todo o mecanismo auditado da
dissertação), **referências por artigo como AVISO** (não bloqueante) e
**testes mínimos + reais**. O usuário também forneceu
`Dissertação_coxia_v1.docx` para testes reais nesta máquina (Word COM
disponível).

## 2. Fundamento normativo

- **Manual UFLA 6ª ed., pág. 26:** na UFLA, os programas de pós-graduação
  definem o formato final do trabalho — texto integral **ou artigos**.
  O manual inclui modelo de sumário em formato de artigo (Figura 3.23):
  trabalho dividido em partes (PRIMEIRA PARTE; SEGUNDA PARTE – ARTIGOS;
  TERCEIRA PARTE), artigos independentes conforme NBR 6022:2018.
- **Manual UFLA 6ª ed., §5, pág. 91:** "Em caso de trabalhos em formatos
  alternativos, como artigos, deve haver lista própria no fim dos mesmos";
  dissertações/teses em formato de artigos **encaminhados e/ou aceitos para
  publicação podem manter as referências conforme as normas do periódico**.

Por isso a modalidade foi implementada como **variante de estrutura do corpo**,
não como tipo de documento novo: capa, folha de rosto, ficha catalográfica,
folha de aprovação, resumo, abstract, sumário, indicadores de impacto e TODAS
as regras de formatação do Manual continuam exatamente as da dissertação já
auditada (13/13 gates na última auditoria completa).

## 3. O que mudou no código

| Arquivo | Mudança |
|---|---|
| [src/ufla-rules.ts](../src/ufla-rules.ts) | Campo `articleBasedFormat?: boolean` em `AcademicFields` (+ default `false` em `emptyAcademicFields`) e helper `isArticleBasedDissertation()` |
| [src/components/WorkTypeSelector.tsx](../src/components/WorkTypeSelector.tsx) | Opção **"Dissertação por artigos"** (checkbox sob o tipo Dissertação) com orientação: sumário em partes, lista de "Referências" própria de cada artigo, normas do periódico quando encaminhado/aceito |
| [src/App.tsx](../src/App.tsx) | Wiring da variante (`handleArticleBasedFormatChange` via `setFields`; persiste em rascunhos/importação) |
| [src/validators.ts](../src/validators.ts) | `addArticleBasedIssues()`: avisos `article-based-articles-missing` (nenhum cabeçalho "ARTIGO N" no corpo) e `article-based-references-missing` (artigo sem lista própria ao fim; a lista geral do fim não substitui a do artigo); supressão do falso positivo `document-structure-content-after-references` na variante |
| [src/styles.css](../src/styles.css) | CSS da variante (`.work-type-variant*`) |

**Sem mudanças** no exportador (`export-docx.ts`), preview, gates da auditoria,
validador de checklists pré-existentes e CLI do skill — o DOCX gerado segue o
fluxo já auditado da dissertação.

## 4. Testes automatizados

- `tests/unit/article-based-dissertation.test.ts` — **7/7 PASSED**: estrutura
  completa sem avisos; artigo sem refs → aviso apontando "Artigo 1" com menção
  às normas do periódico; corpo sem artigos → aviso estrutural (partes do
  sumário); inércia para tese/texto integral; falso positivo "conteúdo após
  referências" suprimido SOMENTE na variante (continua no formato padrão);
  frase no corpo iniciada por "Artigo 2..." não divide blocos.
- **Suíte `tests/unit` + `tests/rendering`: 56 arquivos, 473/473 PASSED.**
- **e2e Playwright (`npm run e2e`): 14/14 PASSED** (32,7s), incluindo o fluxo
  real do app (importar → preencher → gerar → baixar → Word) com o DOCX
  original e o fluxo `dissertacao → DOCX → preview`.
- **`npx tsc --noEmit`: 0 erros** · **lint: 0 erros, 0 avisos** nos arquivos
  alterados · **`npm run build`: OK** (tsc + vite).

## 5. Testes reais (com o documento do usuário) — evidência nesta máquina

Fonte: `Dissertação_coxia_v1.docx` ("NA COXIA DA PRODUÇÃO DO CONHECIMENTO
CIENTÍFICO…", autor Alexandre José de Oliveira, Programa Educação Científica
e Ambiental, orientadora Professora Doutora Jennifer Caroline de Sousa —
workType `dissertacao` detectado pela importação).

| Teste | Resultado |
|---|---|
| **Round-trip real** (`npx tsx tmp/test-article-based-real.mts`): importação do DOCX do usuário → variante ativada → `validateWork` → exportação | PASS — texto do editor 216.476 caracteres, 13 tabelas e 1 imagem importadas; **3 artigos detectados** ("ARTIGO 1", "ARTIGO 2", "ARTIGO 3"), cada um com RESUMO e própria lista `# REFERÊNCIAS` → **0 avisos da variante, 0 erros bloqueantes** |
| **Validador de conformidade UFLA** (`npm run skill:validate -- … --type=dissertacao`) sobre o DOCX gerado | **APROVADO — 68 ✅ / 0 ❌** (A4 11906×16838 twip, margens 3-2-3-2 cm, Times 12 pt, TOC, campo de página Word, 37 referências) |
| **Word real (COM)** — abrir, atualizar campos/TOC, exportar PDF (`scripts/ufla-compliance/render-docx-to-pdf.ps1`) | Abertura **sem janela de reparo**; **PDF de 111 folhas**, 1ª página em **A4 físico 595.32×841.92 pt** |
| Nota de verificação | O texto "Ficha catalográfica detectada…" visível na página da FICHA provém do **DOCX original do usuário** (presente no `word/document.xml` do arquivo fonte) — round-trip fiel, não é vazio do exportador |

Artefatos (git-ignored): `artifacts/dissertacao-por-artigos/coxia-por-artigos.docx`
e `coxia-por-artigos.pdf` (reprodução: os comandos acima).

## 6. Como usar

1. Selecionar **tipo "Dissertação"** e marcar **"Dissertação por artigos"**.
2. Importar/escrever no editor os artigos, cada um com cabeçalho
   (`ARTIGO 1 – Título…`) e a lista `REFERÊNCIAS` ao fim (a lista geral do fim
   do trabalho continua existindo para os elementos comuns).
3. Gerar o DOCX (mesmo botão; estrutura pré-textual e formatação idênticas à
   dissertação) e conferir avisos/pendências no painel de validação — avisos da
   variante **não bloqueiam** a geração.

## 7. Limitações e próximos passos (não executados nesta rodada)

- `articleBasedFormat` **não muda o conteúdo do DOCX gerado** (cenário
  decidido): a moldura das PARTES entra como cabeçalhos escritos pelo usuário
  e o sumário é o campo atualizável do Word/LibreOffice (comportamento padrão
  já da dissertação). Caso um programa exija moldura automática
  (PRIMEIRA/SEGUNDA/TERCEIRA PARTE), é o próximo refinamento do exportador
  (ver decisão 014, itens "Fora do escopo").
- Fixture no `run-gate-per-type.ts` dedicada à variante (hoje o gate cobre a
  dissertação padrão; a variante reusa o mesmo fluxo).
- Auditoria completa `npm run ufla:audit` NÃO foi rodada nesta rodada (o
  estado canônico de gates segue o de 2026-10-11; as mudanças não tocam o
  exportador). Rodar na próxima regeneração de evidências.
