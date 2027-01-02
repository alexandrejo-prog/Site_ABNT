import { generateCpgDocxBlob } from "../src/export-cpg-docx";
import type { ImportedTable } from "../src/imported-tables";
import { emptyAcademicFields } from "../src/ufla-rules";
import { writeFileSync } from "fs";

async function generateFixture() {
  const fields = emptyAcademicFields();
  fields.workType = "resumo_expandido_cpg";
  fields.title = "A LAVAGEM DO OURO E A LAVAGEM DA MEMÓRIA";
  fields.author = "João da Silva Ferreira¹, Maria Santos², Pedro Oliveira³";
  fields.program = "¹ Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n² Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n³ Departamento de Ciência da Computação/ICET – Universidade Federal de Lavras (UFLA)\n⁴ Programa de Pós-Graduação em Ciência da Computação/ICET – UFLA\nCaixa Postal 3037\nCEP 37200-000";
  fields.course = "Emails: alexandre@ufla.br; maria@ufla.br; pedro@ufla.br";
  fields.resumo = "Este trabalho apresenta uma análise sobre a lavagem do ouro e a lavagem da memória no contexto histórico brasileiro. A pesquisa utiliza metodologia qualitativa com análise documental e revisão bibliográfica. Os resultados indicam que ambos os processos compartilham características de ocultamento e transformação de vestígios. Conclui-se que a memória histórica passa por processos análogos à lavagem do ouro. Palavras-chave: História do Brasil. Mineração. Memória social.";
  fields.palavrasChave = "História do Brasil; Mineração; Memória social";
  fields.abstractText = "This work presents an analysis of gold washing and memory washing in the Brazilian historical context. The research uses qualitative methodology with documentary analysis and literature review. Results indicate both processes share characteristics of concealment and transformation of traces. It concludes that historical memory undergoes processes analogous to gold washing. Keywords: Brazilian History. Mining. Social Memory.";
  fields.keywords = "Brazilian History; Mining; Social Memory";
  fields.referencias = `AULER, Gilberto. História do Brasil: uma abordagem crítica. 5. ed. São Paulo: Editora Ática, 2018. 456 p.

BRASIL. Lei nº 11.091, de 12 de janeiro de 2005. Regulamenta o § 2º do art. 80 da Lei nº 9.394, de 20 de dezembro de 1996, que estabelece as diretrizes e bases da educação nacional. Brasília, DF: Presidência da República, 2005. Disponível em: https://www.planalto.gov.br/ccivil_03/_ato2004-2006/2005/lei/l11091.htm. Acesso em: 10 jan. 2026.

CAPES. Relatório Quadrienal 2017-2020: avaliação da pós-graduação stricto sensu. Brasília, DF: CAPES, 2021. Disponível em: https://sucupira.capes.gov.br/sucupira/public/consultas/coleta/relatorioQuadrienal.jsf. Acesso em: 15 fev. 2026.

CELLARD, Andréa. Metodologia da pesquisa científica. São Paulo: Atlas, 2019. 280 p.

DARDOT, Pierre; LAVAL, Christian. A nova razão do mundo: ensaio sobre a sociedade neoliberal. São Paulo: Boitempo, 2016. 432 p.

SILVA, João et al. A mineração no Brasil colonial. 2. ed. São Paulo: Editora Universidade, 2020. 256 p.

SOUSA, Maria. Memória e história: teorias e práticas. Rio de Janeiro: Editora FGV, 2019. 180 p.`;

  const editorText = `# 1 INTRODUÇÃO
A lavagem do ouro foi um processo fundamental na economia colonial brasileira. Este trabalho analisa as similaridades entre a lavagem do ouro e a lavagem da memória histórica.

## 1.1 Contexto histórico
Durante o ciclo do ouro, a lavagem era o processo de separação do metal precioso do cascalho.

## 1.2 Problematização
A memória histórica também passa por processos de "lavagem" onde vestígios são ocultados ou transformados.

# 2 PERCURSO METODOLÓGICO
A pesquisa adotou abordagem qualitativa com análise documental.

## 2.1 Fontes documentais
Foram consultados arquivos da Biblioteca Nacional e do Arquivo Público Mineiro.

## 2.2 Análise de dados
Utilizou-se análise de conteúdo temática.

[[Tabela importada preservada: tabela-1]]
Fonte: Elaborado pelo autor (2026).

# 3 RESULTADOS E DISCUSSÃO
Os resultados demonstram paralelos entre os dois processos.

## 3.1 Quadro comparativo
[[Quadro importado preservado: quadro-1]]
Fonte: Elaborado pelo autor (2026).

## 3.2 Discussão teórica
Conforme SILVA (2020, p. 45), a mineração transformou a sociedade colonial.

## 3.3 Figura ilustrativa
[[Imagem importada preservada: figura-1]]
Fonte: Elaborado pelo autor (2026).

# 4 CONSIDERAÇÕES FINAIS
Conclui-se que a memória histórica passa por processos análogos à lavagem do ouro.`;

  // Minimal PNG buffer (portrait 200x400)
  const pngData = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 200, 0, 0, 1, 60, 8, 6, 0, 0, 0, 173, 102, 23, 171, 0, 0, 0, 13, 73, 68, 65, 84, 120, 96, 96, 0, 0, 0, 2, 0, 1, 226, 33, 188, 51, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);

  const importedTables: ImportedTable[] = [
    {
      id: "tabela-1",
      caption: "Tabela 1 - Comparativo entre processos",
      source: "Fonte: Elaborado pelo autor (2026).",
      rowCount: 4,
      columnCount: 3,
      rows: [
        [{ text: "Aspecto" }, { text: "Lavagem do Ouro" }, { text: "Lavagem da Memória" }],
        [{ text: "Processo" }, { text: "Separação física" }, { text: "Transformação simbólica" }],
        [{ text: "Resultado" }, { text: "Ouro puro" }, { text: "Narrativa oficial" }],
        [{ text: "Vestígios" }, { text: "Cascalho descartado" }, { text: "Esquecimento seletivo" }],
      ],
      hasGridSpan: false,
      hasVerticalMerge: false,
      status: "preserved",
      position: 1,
      origin: "docx-table",
    },
    {
      id: "quadro-1",
      caption: "Quadro 1 - Síntese dos resultados",
      source: "Fonte: Elaborado pelo autor (2026).",
      rowCount: 3,
      columnCount: 2,
      rows: [
        [{ text: "Critério" }, { text: "Resultado" }],
        [{ text: "Similaridade" }, { text: "Alta" }],
        [{ text: "Diferença" }, { text: "Natureza do processo" }],
      ],
      hasGridSpan: false,
      hasVerticalMerge: false,
      status: "preserved",
      position: 2,
      origin: "docx-table",
    },
  ];

  const importedImages = [
    {
      id: "figura-1",
      data: pngData,
      caption: "Figura 1 - Esquema conceitual da lavagem",
      source: "Fonte: Elaborado pelo autor (2026).",
      position: 3,
      status: "preserved" as const,
      width: 260,
      height: 420,
    },
  ];

  const blob = await generateCpgDocxBlob({
    fields,
    editorText,
    importedImages,
    importedTables,
  });

  const buffer = Buffer.from(await blob.arrayBuffer());
  writeFileSync("A lavagem do ouro e a lavagem da memória.docx", buffer);
  console.log("Fixture gerado com sucesso!");
}

generateFixture().catch(console.error);