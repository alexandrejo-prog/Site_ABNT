/**
 * Normalização de listas de palavras-chave/keywords (Manual UFLA 6ª ed.,
 * 3.1.2.1.8/3.1.2.1.9): termos separados por ponto e vírgula e finalizados por
 * ponto. Unifica as cópias que existiam em export-article-docx e preview-html
 * para o exportador da dissertação usar o MESMO tratamento do artigo.
 */
export function normalizeSemicolonKeywords(value: string): string {
  return value
    .replace(/\s*;\s*/g, "; ")
    .replace(/;\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
