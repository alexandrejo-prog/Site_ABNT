import {
  UFLA_ACADEMIC_PRODUCTION_TYPE_IDS,
  type UflaAcademicProductionTypeId,
} from "./academic-production-types";

export const WORK_TYPES = [
  "artigo",
  "resumo_cpg",
  "resumo_expandido_cpg",
  "artigo_completo_cpg",
  "monografia",
  "dissertacao",
  "tese",
  "projeto_pesquisa",
  ...UFLA_ACADEMIC_PRODUCTION_TYPE_IDS,
  "outro",
] as const;

export type WorkType = (typeof WORK_TYPES)[number];
export type WorkTypeValue = WorkType | "";

export const WORK_TYPE_LABELS: Record<WorkType, string> = {
  artigo: "Artigo acadêmico simples",
  resumo_cpg: "Resumo CPG/UFLA (1 página)",
  resumo_expandido_cpg: "Resumo expandido CPG/UFLA (4 a 6 páginas)",
  artigo_completo_cpg: "Artigo completo CPG/UFLA (8 a 14 páginas)",
  monografia: "Monografia",
  dissertacao: "Dissertação",
  tese: "Tese",
  projeto_pesquisa: "Projeto de pesquisa (NBR 15287:2025)",
  artigo_cientifico_ufla: "Artigo cientifico",
  patente_ufla: "Patente",
  revisao_sistematica_ufla: "Revisao sistematica e aprofundada da literatura",
  estudo_caso_ufla: "Estudo de caso ou casos multiplos",
  software_aplicativo_ufla: "Desenvolvimento de software e aplicativos",
  cultivar_ufla: "Cultivar",
  relatorio_estagio_ufla: "Relatorio de estagio",
  proposta_intervencao_ufla: "Proposta de intervencao em procedimentos clinicos ou de servico pertinente",
  outro: "Outro",
};

export type Confidence = "alta" | "media" | "baixa" | "nao-identificado";

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  alta: "alta",
  media: "média",
  baixa: "baixa",
  "nao-identificado": "não identificado",
};

export const ACADEMIC_FIELD_KEYS = [
  "author",
  "title",
  "subtitle",
  "englishTitle",
  "workNature",
  "course",
  "program",
  "advisor",
  "coadvisor",
  "areaConcentracao",
  "location",
  "year",
  "resumo",
  "palavrasChave",
  "abstractText",
  "keywords",
  "introducao",
  "conclusao",
  "referencias",
  "anexos",
  "apendices",
  "dedicatoria",
  "agradecimentos",
  "epigrafe",
  "errata",
  "indicadoresImpacto",
  "impactIndicators",
  "imageWarnings",
  "aprovalDate",
  "approvalMembers",
  "tema",
  "delimitacaoTema",
  "problemaPesquisa",
  "hipotese",
  "objetivoGeral",
  "objetivosEspecificos",
  "justificativa",
  "referencialTeorico",
  "metodologia",
  "cronograma",
  "recursosOrcamento",
  "resultadosEsperados",
  "corpusDados",
  "contextoInstitucional",
  "conclusaoProvisoria",
  "contribuicoesImpactos",
  "impactoSocial",
  "impactoCientifico",
  "impactoEducacional",
  "impactoAmbiental",
  "impactoTecnologico",
  "publicoBeneficiado",
  "aderenciaOds",
  "fichaCatalografica",
] as const;

export type AcademicFieldKey = (typeof ACADEMIC_FIELD_KEYS)[number];

export interface AcademicFields {
  workType: WorkTypeValue;
  author: string;
  title: string;
  subtitle: string;
  englishTitle: string;
  workNature: string;
  course: string;
  program: string;
  advisor: string;
  coadvisor: string;
  areaConcentracao: string;
  location: string;
  year: string;
  resumo: string;
  palavrasChave: string;
  abstractText: string;
  keywords: string;
  introducao: string;
  conclusao: string;
  referencias: string;
  anexos: string;
  apendices: string;
  dedicatoria: string;
  agradecimentos: string;
  epigrafe: string;
  errata: string;
  indicadoresImpacto: string;
  impactIndicators: string;
  imageWarnings: string;
  aprovalDate: string;
  approvalMembers: string[];
  tema: string;
  delimitacaoTema: string;
  problemaPesquisa: string;
  hipotese: string;
  objetivoGeral: string;
  objetivosEspecificos: string;
  justificativa: string;
  referencialTeorico: string;
  metodologia: string;
  cronograma: string;
  recursosOrcamento: string;
  resultadosEsperados: string;
  corpusDados: string;
  contextoInstitucional: string;
  conclusaoProvisoria: string;
  contribuicoesImpactos: string;
  impactoSocial: string;
  impactoCientifico: string;
  impactoEducacional: string;
  impactoAmbiental: string;
  impactoTecnologico: string;
  publicoBeneficiado: string;
  aderenciaOds: string;
  listaQuadros: string;
  listaGraficos: string;
  listaTabelas: string;
  listaSiglas: string;
  listaAbreviaturas: string;
  listaSimbolos: string;
  glossario: string;
  /** Índice remissivo (Manual UFLA §3.1.2.4.4 / NBR 6034 — elemento opcional pós-textual, impresso após anexos). */
  indice: string;
  referencesPlacement: "bibliography" | "footnote";
  /**
   * Variante da dissertação "por artigos" (Manual UFLA §3, pág. 26 e §5, pág. 91):
   * corpo organizado em artigos independentes (NBR 6022), cada um com a própria
   * lista de "Referências"; artigos encaminhados/aceitos podem manter as normas
   * do periódico. O exportador (estrutura pré-textual e regras) é o mesmo da
   * dissertação — a variante só muda orientação estrutural e validações.
   */
  articleBasedFormat?: boolean;
  /** Texto da ficha catalográfica oficial (Manual UFLA §6.1: colar texto ou inserir imagem/PDF). */
  fichaCatalografica: string;
}

const TWIPS_PER_CM = 567;

export function cmToTwip(valueInCm: number): number {
  return Math.round(valueInCm * TWIPS_PER_CM);
}

export const CPG_RULES = {
  source: "Templates do Congresso de Pós-Graduação da UFLA (CPG)",
  margins: {
    topCm: 3.5,
    bottomCm: 2.5,
    leftCm: 3,
    rightCm: 3,
    topTwip: cmToTwip(3.5),
    bottomTwip: cmToTwip(2.5),
    leftTwip: cmToTwip(3),
    rightTwip: cmToTwip(3),
  },
  typography: {
    fontFamily: "Times",
    bodyFontSizePt: 12,
    paragraphBeforePt: 6,
    titleFontSizePt: 16,
    sectionTitleFontSizePt: 13,
    subsectionTitleFontSizePt: 12,
    emailFontFamily: "Courier New",
    emailFontSizePt: 10,
    captionFontFamily: "Helvetica",
    captionFontSizePt: 10,
    abstractSideIndentCm: 0.8,
    paragraphFirstLineCm: 1.27,
    referenceHangingCm: 0.5,
  },
  pageLimits: {
    resumo_cpg: { min: 1, max: 1 },
    resumo_expandido_cpg: { min: 4, max: 6 },
    artigo_completo_cpg: { min: 8, max: 14 },
  },
  pageNumbersSuppressed: true,
  output: "PDF obrigatório para submissão no CPG.",
} as const;

// Regras extraídas do Manual de normalização da UFLA e mantidas aqui como
// fonte única para evitar números mágicos no gerador DOCX e nos testes.

// Referência canônica do Manual de Normalização da UFLA (6. ed., 2025), usada
// como fixture/base de comparação nos testes de referências.
export const UFLA_MANUAL_REFERENCE =
  "UNIVERSIDADE FEDERAL DE LAVRAS. Manual de normalização e estrutura de trabalhos acadêmicos: TCCs, monografias, dissertações e teses. 6. ed. rev., atual. e ampl. Lavras: UFLA, 2025.";

export const UFLA_RULES = {
  source:
    "Manual de normalização e estrutura de trabalhos acadêmicos da UFLA, 6. ed.",
  page: {
    format: "A4",
    widthTwip: 11906,
    heightTwip: 16838,
    // Tab direito de conteúdo (16 cm): sumário/lista de ilustrações e tabelas
    // (leader de pontos) e numeração de equações à direita (Manual §3.2.8).
    tabRightTwip: cmToTwip(16),
  },
  margins: {
    topCm: 3,
    leftCm: 3,
    bottomCm: 2,
    rightCm: 2,
    topTwip: cmToTwip(3),
    leftTwip: cmToTwip(3),
    bottomTwip: cmToTwip(2),
    rightTwip: cmToTwip(2),
  },
  header: {
    distanceFromTopCm: 2,
    distanceFromTopTwip: cmToTwip(2),
    pageNumberAlignment: "right",
  },
  footer: {
    distanceFromBottomCm: 2,
    distanceFromBottomTwip: cmToTwip(2),
  },
  typography: {
    fontFamily: "Times New Roman",
    bodyFontSizePt: 12,
    coverAuthorFontSizePt: 14,
    coverTitleFontSizePt: 16,
    longQuoteFontSizePt: 11,
    noteFontSizePt: 11,
    captionFontSizePt: 12,
    captionDescriptionFontSizePt: 10,
    sourceFontSizePt: 11,
    pageNumberFontSizePt: 10,
    lineSpacing: 1.5,
    simpleLineSpacing: 1,
    paragraphFirstLineCm: 1.25,
    paragraphFirstLineTwip: cmToTwip(1.25),
    paragraphFirstLineTemplateCm: 1.25,
    paragraphFirstLineTemplateTwip: cmToTwip(1.25),
    longQuoteLeftIndentCm: 4,
    longQuoteLeftIndentTwip: cmToTwip(4),
    // Nota descritiva da folha de rosto (Manual UFLA 3.1.2.1.1, item c):
    // "Deve ser alinhada com recuo do meio da página para a margem direita e
    // digitada em espaço simples". Os valores vêm do modelo oficial da UFLA
    // (baseline artifacts/baselines/dissertacao-referencia.docx):
    // <w:ind w:left="5388" w:right="848"/>.
    naturezaRecuoEsquerdoCm: 9.5,
    naturezaRecuoEsquerdoTwip: 5388,
    naturezaRecuoDireitoCm: 1.5,
    naturezaRecuoDireitoTwip: 848,
  },
  spacing: {
    bodyLineTwip: 360,
    singleLineTwip: 240,
    afterParagraphTwip: 0,
    beforePrimaryTitleTwip: 240,
    afterPrimaryTitleTwip: 240,
    // Recuo deslocante (hanging) das referências: 0,5 cm (NBR 6023).
    referenceHangingCm: 0.5,
    referenceHangingTwip: cmToTwip(0.5),
  },
  structure: {
    preTextualOrder: [
      "capa",
      "folha de rosto",
      "ficha catalográfica",
      "folha de aprovação",
      "dedicatória",
      "agradecimentos",
      "epígrafe",
      "resumo",
      "abstract",
      "indicadores de impacto",
      "impact indicators",
      "lista de ilustrações",
      "lista de tabelas",
      "sumário",
    ],
    textualOrder: ["introdução", "desenvolvimento", "conclusão"],
    postTextualOrder: ["referências", "glossário", "apêndices", "anexos", "índice"],
  },
  titles: {
    primaryUppercase: true,
    primaryBold: true,
    unnumberedUppercase: true,
    unnumberedCentered: true,
    maxProgressiveLevel: 5,
  },
  pagination: {
    preTextualCountedFromTitlePage: true,
    coverCounted: false,
    catalogCardCounted: false,
    visibleFromFirstTextualPage: true,
    firstTextualElement: "INTRODUÇÃO",
    format: "arabic",
  },
  illustrations: {
    labels: ["Figura", "Quadro", "Gráfico", "Mapa", "Imagem", "Ilustração"],
    titleAbove: true,
    sourceBelow: true,
    sourceRequired: true,
    centered: true,
    titleFontSizePt: 12,
    sourceFontSizePt: 11,
  },
  tables: {
    titleLabel: "Tabela",
    titleAbove: true,
    sourceBelow: true,
    sourceRequired: true,
    centered: true,
    titleFontSizePt: 12,
    sourceFontSizePt: 11,
  },
  references: {
    title: "REFERÊNCIAS",
    alignment: "left",
    lineSpacing: 1,
    separatedBySingleBlankLine: true,
    highlight: "bold",
    etAlItalic: true,
  },
  implementedRules: [
    "Página A4 com margens superior/esquerda de 3 cm e inferior/direita de 2 cm.",
    "Fonte Times New Roman ou similar, texto 12, citações longas/notas/fontes/legendas 11.",
    "Espaçamento 1,5 no corpo e simples em referências, citações longas, legendas e fontes.",
    "Capa, folha de rosto, resumo, abstract, indicadores, listas, sumário, corpo, referências, anexos e apêndices no fluxo DOCX.",
    "Sumário com campo atualizável pelo Word (teses/dissertações).",
    "Numeração visível apenas na seção textual/pós-textual, no cabeçalho superior direito.",
    "Detecção de runs OOXML com negrito, itálico e sublinhado.",
    "Referências com recuo deslocado de 0,5 cm (NBR 6023).",
    "Anexos após apêndices na ordem pós-textual.",
    "Quadros com bordas fechadas em todos os lados; Tabelas com bordas top/bottom/internas apenas.",
    "Títulos de seção primária com espaçamento 1,5 antes do texto.",
    "Sumário: apenas seções primárias em negrito.",
  ],
} as const;

export function isAdvisorRequired(workType: WorkTypeValue): boolean {
  return workType === "monografia" || workType === "dissertacao" || workType === "tese";
}

export function requiresImpactIndicators(workType: WorkTypeValue): boolean {
  return workType === "dissertacao" || workType === "tese";
}

export function isCpgWork(workType: WorkTypeValue): boolean {
  return workType === "resumo_cpg" || workType === "resumo_expandido_cpg" || workType === "artigo_completo_cpg";
}

export function isResearchProject(workType: WorkTypeValue): boolean {
  return workType === "projeto_pesquisa";
}

/**
 * Variante "dissertação por artigos" (Manual UFLA): o tipo de trabalho permanece
 * "dissertacao" (exportador e regras idênticos) e esta variante é uma opção de
 * estrutura do corpo — artigos independentes com lista de "Referências" própria.
 */
export function isArticleBasedDissertation(workType: WorkTypeValue, articleBasedFormat?: boolean): boolean {
  return workType === "dissertacao" && articleBasedFormat === true;
}

export function isUflaCollectionWork(workType: WorkTypeValue): workType is UflaAcademicProductionTypeId {
  return UFLA_ACADEMIC_PRODUCTION_TYPE_IDS.includes(workType as UflaAcademicProductionTypeId);
}

export function emptyAcademicFields(): AcademicFields {
  return {
    workType: "",
    author: "",
    title: "",
    subtitle: "",
    englishTitle: "",
    workNature: "",
    course: "",
    program: "",
    advisor: "",
    coadvisor: "",
    areaConcentracao: "",
    location: "Lavras - MG",
    year: new Date().getFullYear().toString(),
    resumo: "",
    palavrasChave: "",
    abstractText: "",
    keywords: "",
    introducao: "",
    conclusao: "",
    referencias: "",
    anexos: "",
    apendices: "",
    dedicatoria: "",
    agradecimentos: "",
    epigrafe: "",
    errata: "",
    indicadoresImpacto: "",
    impactIndicators: "",
    imageWarnings: "",
    aprovalDate: "",
    approvalMembers: [],
    tema: "",
    delimitacaoTema: "",
    problemaPesquisa: "",
    hipotese: "",
    objetivoGeral: "",
    objetivosEspecificos: "",
    justificativa: "",
    referencialTeorico: "",
    metodologia: "",
    cronograma: "",
    recursosOrcamento: "",
    resultadosEsperados: "",
    corpusDados: "",
    contextoInstitucional: "",
    conclusaoProvisoria: "",
    contribuicoesImpactos: "",
    impactoSocial: "",
    impactoCientifico: "",
    impactoEducacional: "",
    impactoAmbiental: "",
    impactoTecnologico: "",
    publicoBeneficiado: "",
    aderenciaOds: "",
    listaQuadros: "",
    listaGraficos: "",
    listaTabelas: "",
    listaSiglas: "",
    listaAbreviaturas: "",
    listaSimbolos: "",
    glossario: "",
    indice: "",
    referencesPlacement: "bibliography",
    articleBasedFormat: false,
    fichaCatalografica: "",
  };
}

export function emptyConfidenceMap(): Record<AcademicFieldKey, Confidence> {
  return ACADEMIC_FIELD_KEYS.reduce(
    (map, key) => ({
      ...map,
      [key]: "nao-identificado" as Confidence,
    }),
    {} as Record<AcademicFieldKey, Confidence>,
  );
}
