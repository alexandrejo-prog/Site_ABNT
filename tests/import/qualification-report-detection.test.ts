import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import {
  identifyAcademicFields,
  importDocumentFile,
} from "../../src/import-docx";
import { normalizeWorkType } from "../../src/work-type-resolver";

/**
 * Relatório de qualificação de Mestrado: segue a formatação da dissertação a
 * ser defendida (Manual UFLA). Modelado a partir do Relatorio_Qualificação_V2
 * real do usuário (folha de rosto + resumo + corpo que cita teses de terceiros).
 */
const MASTER_QUALIFICATION_REPORT = `UNIVERSIDADE FEDERAL DE LAVRAS

NA COXIA DA PRODUÇÃO DO CONHECIMENTO CIENTÍFICO: MÉTRICAS, TRABALHO E RECONHECIMENTO DO SERVIÇO TÉCNICO-ADMINISTRATIVO EM EDUCAÇÃO NA UNIVERSIDADE PÚBLICA BRASILEIRA

ALEXANDRE JOSÉ DE OLIVEIRA

LAVRAS - MG
2026

ALEXANDRE JOSÉ DE OLIVEIRA

NA COXIA DA PRODUÇÃO DO CONHECIMENTO CIENTÍFICO: MÉTRICAS, TRABALHO E RECONHECIMENTO DO SERVIÇO TÉCNICO-ADMINISTRATIVO EM EDUCAÇÃO NA UNIVERSIDADE PÚBLICA BRASILEIRA

Relatório de qualificação entregue à Universidade Federal de Lavras, como parte das exigências do Programa de Pós-Graduação em Educação Científica e Ambiental, na linha de concentração História e Filosofia da Ciência, para obtenção do título de Mestre em Ciências.

Orientadora: Professora Doutora Jennifer Caroline de Sousa

LAVRAS - MG
2026

RESUMO

Este relatório de qualificação investiga a invisibilização histórica e estrutural dos Servidores Técnico-Administrativos em Educação na universidade pública brasileira. A pesquisa terá abordagem qualitativa, de caráter exploratório e descritivo.

Palavras-chave: Servidores Técnico-Administrativos em Educação; universidade pública; trabalho invisível.

ABSTRACT

This qualification report investigates the historical invisibility of Technical-Administrative Education Staff within the Brazilian public university.

Keywords: Technical-Administrative Education Staff; public university; invisible work.

1 INTRODUÇÃO

A universidade pública brasileira constitui uma instituição social atravessada por múltiplas finalidades históricas. A TESE DE OLIVEIRA (2016), INTITULADA "PRODUÇÃO DE CONHECIMENTO NA UFLA", DEFENDE QUE OS TAEs OCUPAM A COXIA DA PRODUÇÃO CIENTÍFICA.

REFERÊNCIAS

OLIVEIRA, Alexandre José de. A coxia da produção do conhecimento científico. 2016. Tese (Doutorado em Educação Científica e Ambiental) – Universidade Federal de Lavras, Lavras, 2016.`;

/**
 * Relatório de qualificação de Doutorado: mesma estrutura, mas segue a
 * formatação da tese a ser defendida.
 */
const DOCTORATE_QUALIFICATION_REPORT = `UNIVERSIDADE FEDERAL DE LAVRAS

TÍTULO DA PESQUISA DE DOUTORADO EM EDUCAÇÃO

AUTOR DO DOUTORADO

LAVRAS - MG
2026

AUTOR DO DOUTORADO

TÍTULO DA PESQUISA DE DOUTORADO EM EDUCAÇÃO

Relatório de qualificação entregue à Universidade Federal de Lavras, como parte das exigências do Programa de Pós-Graduação em Educação, para obtenção do título de Doutor em Ciências.

Orientador: Professor Doutor José da Silva

LAVRAS - MG
2026

RESUMO

Este relatório de qualificação apresenta o projeto de pesquisa de doutorado em educação.

Palavras-chave: Educação; doutorado.

1 INTRODUÇÃO

O texto do relatório começa aqui, descrevendo a pesquisa pretendida.

REFERÊNCIAS

SILVA, José da. Educação e trabalho. 2020.`;

/** Dissertação comum que CITA teses de terceiros no corpo e nas referências. */
const DISSERTATION_CITING_OTHER_THESES = `UNIVERSIDADE FEDERAL DE LAVRAS

UM ESTUDO SOBRE A GESTÃO UNIVERSITÁRIA

MARIA DA SILVA

LAVRAS - MG
2026

MARIA DA SILVA

UM ESTUDO SOBRE A GESTÃO UNIVERSITÁRIA

Dissertação apresentada à Universidade Federal de Lavras, como parte das exigências do Programa de Pós-Graduação em Administração, para obtenção do título de Mestre em Ciências.

Orientadora: Professora Doutora Ana Souza

LAVRAS - MG
2026

RESUMO

Esta dissertação analisa a gestão universitária sob a perspectiva dos servidores técnicos.

Palavras-chave: Gestão; universidade.

ABSTRACT

This dissertation analyzes university management.

Keywords: Management; university.

1 INTRODUÇÃO

A literatura sobre gestão cita frequentemente a TESE DE OLIVEIRA (2016) e a SÍNTESE feita por autores clássicos.

REFERÊNCIAS

OLIVEIRA, Alexandre José de. Gestão universitária. 2016. Tese (Doutorado em Administração) – Universidade Federal de Lavras, Lavras, 2016.

SILVA, Maria da. A gestão das universidades públicas brasileiras. 2020.`;

/** DOCX válido porém sem nenhum conteúdo (0 palavras/caracteres), com a mesma
 *  estrutura de partes que o Word grava (rels/styles/settings). */
function emptyWordDocx(): Promise<Blob> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`,
  );
  zip.file(
    "word/styles.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults/></w:styles>`,
  );
  zip.file(
    "word/settings.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"/>`,
  );
  return zip.generateAsync({ type: "blob" });
}

describe("relatório de qualificação (formatação de dissertação/tese)", () => {
  it("detecta relatório de qualificação de MESTRADO como dissertação", () => {
    const identified = identifyAcademicFields(MASTER_QUALIFICATION_REPORT);

    expect(identified.fields.workType).toBe("dissertacao");
    expect(identified.fields.author).toContain("ALEXANDRE JOSÉ DE OLIVEIRA");
    expect(identified.fields.title).toContain("COXIA DA PRODUÇÃO");
    expect(identified.fields.advisor).toContain("Jennifer Caroline de Sousa");
    expect(identified.fields.program).toContain("Educação Científica e Ambiental");
    // A citação "A TESE DE OLIVEIRA (2016)" no corpo e "Tese (Doutorado)" nas
    // referências NÃO podem converter o relatório de Mestrado em "tese".
    expect(identified.fields.workType).not.toBe("tese");
  });

  it("detecta relatório de qualificação de DOUTORADO como tese", () => {
    const identified = identifyAcademicFields(DOCTORATE_QUALIFICATION_REPORT);

    expect(identified.fields.workType).toBe("tese");
  });

  it("dissertação que cita teses de terceiros no corpo/referências permanece dissertação (sem falso positivo)", () => {
    const identified = identifyAcademicFields(DISSERTATION_CITING_OTHER_THESES);

    expect(identified.fields.workType).toBe("dissertacao");
  });

  it("normaliza rótulos de relatório de qualificação para dissertação/tese", () => {
    expect(normalizeWorkType("Relatório de Qualificação (Mestrado)")).toBe("dissertacao");
    expect(normalizeWorkType("Relatório de Qualificação de Doutorado")).toBe("tese");
    expect(normalizeWorkType("relatório de qualificação")).toBe("dissertacao");
  });
});

describe("importação de documento vazio (DOCX salvo em branco)", () => {
  it("recusa DOCX válido sem nenhum texto, imagem ou tabela com mensagem orientativa", async () => {
    const emptyFile = new File(
      [await (await emptyWordDocx()).arrayBuffer()],
      "Relatorio_3V.docx",
      { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },

    );

    await expect(importDocumentFile(emptyFile)).rejects.toThrow(/vazio|salvo em branco/i);
  });

  it("importa arquivo TXT vazio retornando campos vazios controlados", async () => {
    const emptyFile = new File([""], "vazio.txt", { type: "text/plain" });

    const result = await importDocumentFile(emptyFile);

    expect(result.text).toBe("");
    expect(result.fields.title).toBe("");
    expect(result.fields.author).toBe("");
    expect(result.fields.resumo).toBe("");
    expect(result.fields.referencias).toBe("");
    expect(result.blocks).toHaveLength(0);
    expect(result.messages).toBeDefined();
  });
});
