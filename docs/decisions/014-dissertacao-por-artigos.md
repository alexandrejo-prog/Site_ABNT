# 014 — Variante "dissertação por artigos" (base da dissertação, Manual UFLA)

- **Data:** 2026-10-24
- **Escopo:** nova opção de estrutura para dissertação (corpo organizado em artigos), conforme Manual de Normalização da UFLA (6ª ed.) — pág. 26 ("Na UFLA, os programas de pós-graduação definem o formato final do trabalho, que pode ser em texto integral, ou artigos") e pág. 91 ("Em caso de trabalhos em formatos alternativos, como artigos, deve haver lista própria no fim dos mesmos." + "As dissertações e teses em formato de artigos encaminhados e/ou aceitos para publicação podem manter as referências elaboradas conforme as normas do período científico.")

## Decisões

1. **Variante, não tipo novo.** O Manual trata o formato por artigos como opção de estrutura da dissertação (os elementos pré-textuais e as regras de formatação são os mesmos). Implementação como campo da variante em `AcademicFields.articleBasedFormat?: boolean` com `workType` permanecendo `"dissertacao"`: **menor superfície de risco**, zero mudanças no exportador (`export-docx.ts`), nos gates (perType/perTypePhysical) e no preview — o DOCX gerado segue todo o fluxo já auditado da dissertação. Um `WorkType` novo exigiria tocar ~20 pontos de `=== "dissertacao"` (resolver, validator, catalog-card, preview, field-detector) sem ganho normativo.

2. **UI.** `WorkTypeSelector` exibe a opção **"Dissertação por artigos"** (checkbox sob o tipo Dissertação) com a orientação: sumário em partes (PRIMEIRA PARTE; SEGUNDA PARTE – ARTIGOS; TERCEIRA PARTE, conforme Figura 3.23 do Manual), cada artigo com própria lista de "Referências", e a disposição legal de manter as normas do periódico quando o artigo já foi encaminhado/aceito. O flag persiste em rascunhos/importação via o objeto de campos (normalização por espalhamento preserva chaves extras).

3. **Validação: avisos, não erros** (decisão do usuário desta rodada):
   - `article-based-articles-missing` — nenhum artigo identificado no corpo (cabeçalho "ARTIGO 1 …"; "ARTIGOS" plural = título de parte, não inicia bloco);
   - `article-based-references-missing` — artigo sem lista de "Referências" própria ao fim (lista do fim do trabalho não substitui a do artigo).
   - Heurística de cabeçalho de artigo: sintaxe `#` **ou** linha curta (≤ 90 carac.) sem pontuação final, para não fragmentar blocos em frases do corpo iniciadas por "Artigo 2 apresenta…".

4. **Falso positivo suprimido.** `document-structure-content-after-references` não se aplica à variante: a lista do artigo é seguida pelo artigo seguinte por definição do formato.

## Testes

`tests/unit/article-based-dissertation.test.ts` (7 testes): estrutura completa alerta zero, artigo sem refs → aviso apontando "Artigo 1", corpo sem artigos → aviso estrutural, inércia para tese/texto integral, supressão do falso positivo (comprovado disparando no formato padrão), frase no corpo não divide blocos. `tests/unit + tests/rendering` (56 arquivos) **473/473**; `tsc --noEmit` 0 erros; lint 0/0 nos arquivos tocados; build OK.

## Implementado nesta rodada

- **Moldura automática das partes** no DOCX e no sumário: `PRIMEIRA PARTE; SEGUNDA PARTE – ARTIGOS; TERCEIRA PARTE` — o exportador insere títulos `ufla_titulo_primario` para cada parte e mantém as referências de cada artigo no próprio artigo (6 testes de regressão aprovados).
- **Palavras-chave e keywords** no formato Manual UFLA 3.1.2.1.8/3.1.2.1.9: alinhamento justificado, espaçamento simples, sem recuo, termos separados por `; `, negrito em `Keywords`, e o mesmo formato aplicado às linhas de palavras-chave dentro dos artigos (3 testes aprovados).
- **Referências sem negrito**: referências bibliográficas nunca devem possuir formatação em negrito no corpo do documento — apenas o título "REFERÊNCIAS" centralizado e negrito (Manual UFLA §25, §25.1). Ocorre o ajuste em `src/docx-shared.ts:referenceRunToTextRun`, forçando `bold: false` nas runs de referência.

## Fora do escopo (futuro)

- E2E dedicado e fixture no `run-gate-per-type.ts` (a variante reusa o fluxo auditado da dissertação; o flag não altera o DOCX gerado).