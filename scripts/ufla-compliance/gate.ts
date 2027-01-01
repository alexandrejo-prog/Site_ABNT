/**
 * Gate de compliance UFLA expandido
 */
import * as fs from 'fs';
import { validatePagination } from './validate-pagination';
import { validateEquations } from './validate-equations';
import { validateOMML } from './validate-omml';
import { validatePageLayout } from './validate-page-layout';
import { validateTypography } from './validate-page-layout';
import { validateCatalogCard, validateToc } from './validate-catalog-toc';
import { validateDocumentStructure } from './validate-document-structure';
import { auditPretextual } from './audit-pretextual';
import { auditTextual } from './audit-textual';
import { auditPosttextual } from './audit-posttextual';
import { auditReferences } from './audit-references';
import { auditCitations } from './audit-citations';
import { auditFigures } from './audit-figures';
import { auditSections } from './audit-sections';
import { writeHtmlReport } from './report';
import { validateCoverLayout } from './validate-cover-layout';
import JSZip from 'jszip';

import type { AuditGap, ExpandedAuditResult, SectionAuditResult, WorkType } from './audit-types';
import type { DocumentType, RequirementStatus, Severity } from './document-type-matrix';

interface GateResult {
  name: string;
  passed: boolean;
  errors: string[];
  warnings: string[];
  meta?: Record<string, unknown>;
}

type ValidatorResult = Array<{
  status: RequirementStatus;
  severity: Severity;
  message: string;
  location?: string;
  suggestion?: string;
}>;

async function checkFooters(docxPath: string): Promise<GateResult> {
  try {
    const buffer = fs.readFileSync(docxPath);
    const zip = await JSZip.loadAsync(buffer);
    const documentXml = (await zip.file("word/document.xml")?.async("string")) ?? "";
    const footnotesXml = (await zip.file("word/footnotes.xml")?.async("string")) ?? "";
    const footerNames = Object.keys(zip.files).filter((name) => /^word\/footer\d+\.xml$/.test(name));
    const footerXmls = await Promise.all(
      footerNames.map(async (name) => (await zip.file(name)?.async("string")) ?? ""),
    );
    const errors: string[] = [];
    const warnings: string[] = [];

    // UFLA-FOOTER-001/002: toda chamada de nota no corpo precisa de definição
    // real e não vazia em word/footnotes.xml.
    const refIds = [
      ...new Set(
        [...documentXml.matchAll(/<w:footnoteReference\b[^>]*w:id="(\d+)"/g)].map((m) => m[1]),
      ),
    ];
    if (refIds.length > 0) {
      if (!footnotesXml) {
        errors.push(`${refIds.length} referência(s) de nota de rodapé no corpo, mas word/footnotes.xml está ausente.`);
      } else {
        const defs = new Map<string, string>();
        for (const m of footnotesXml.matchAll(/<w:footnote\b[^>]*w:id="([^"]+)"[^>]*>([\s\S]*?)<\/w:footnote>/g)) {
          defs.set(m[1], m[2]);
        }
        const missingDefs = refIds.filter((id) => !defs.has(id));
        if (missingDefs.length > 0) {
          errors.push(`Referência(s) de nota de rodapé sem definição em footnotes.xml: ${missingDefs.join(", ")}.`);
        }
        const emptyDefs = refIds.filter((id) => {
          const def = defs.get(id);
          if (!def) return false;
          const text = [...def.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join("").trim();
          return text.length === 0 && !/<w:drawing\b|<w:object\b/.test(def);
        });
        if (emptyDefs.length > 0) {
          errors.push(`Definição(ões) de nota de rodapé vazia(s) em footnotes.xml: ${emptyDefs.join(", ")}.`);
        }
      }
    } else {
      warnings.push("Documento sem notas de rodapé — conteúdo de notas não aplicável.");
    }

    // Manual UFLA 4.5: paginação no cabeçalho superior direito, nunca no rodapé.
    const footersWithPage = footerNames.filter((_, index) => {
      const xml = footerXmls[index] ?? "";
      return /<w:instrText\b[^>]*>\s*PAGE\b/i.test(xml) || /<w:fldSimple\b[^>]*w:instr="[^"]*\bPAGE\b/i.test(xml);
    });
    if (footersWithPage.length > 0) {
      errors.push(`Campo PAGE encontrado no rodapé (${footersWithPage.join(", ")}); a numeração deve ficar no cabeçalho superior direito.`);
    }

    return { name: 'UFLA-044 (rodapés)', passed: errors.length === 0, errors, warnings };
  } catch (err) {
    return {
      name: 'UFLA-044 (rodapés)',
      passed: false,
      errors: [`Falha ao verificar rodapés/notas: ${err instanceof Error ? err.message : String(err)}`],
      warnings: [],
    };
  }
}

function validatorGaps(results: ValidatorResult, section: string): AuditGap[] {
  return results
    .filter((r) => r.status === 'failed')
    .map((r) => ({
      section,
      rule: r.message,
      severity: r.severity === 'critical' ? 'critical' : r.severity === 'major' ? 'major' : 'minor',
      description: r.message,
      suggestion: r.suggestion ?? '',
    }));
}

function sectionPassed(result: SectionAuditResult): boolean {
  return result.passed;
}

function extractRowText(rowXml: string): string {
  const texts: string[] = [];
  const re = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
  let m;
  while ((m = re.exec(rowXml)) !== null) texts.push(m[1]);
  return texts.join(" | ");
}

function looksLikeTitle(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  const titlePatterns = [
    /^Quadro\s*\d*\s*[:\\-–]/i,
    /^Tabela\s*\d*\s*[:\\-–]/i,
    /^Figura\s*\d*\s*[:\\-–]/i,
    /^Gráfico\s*\d*\s*[:\\-–]/i,
    /^Tema\s*[:\\-–]/i,
    /^Tema\s+geral\s*[:\\-–]/i,
    /^Cronograma\s+de\s+ações/i,
    /^Avaliação\s+dos\s+repositórios/i,
    /^Política\s+Institucional\s+de\s+Informação/i,
  ];
  return titlePatterns.some((p) => p.test(t));
}

function looksLikeHeader(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  const cells = t.split(" | ").map((c) => c.trim()).filter((c) => c.length > 0);
  if (cells.length < 2) return false;
  const headerKeywords = [
    "Categoria", "Questão", "Avaliação", "Etapa", "Meses", "Período",
    "Atividades", "Objetivo", "Justificativa", "Introdução", "Metodologia",
    "Resultados", "Considerações", "Objetivos", "Cronograma", "Responsável",
    "Ação", "Atividade", "Critérios", "Perguntas", "Unidade", "Tema",
    "Nome", "Cargo", "Setor", "Data", "Local", "Ano", "Descrição", "Tipo",
    "Quantidade", "Valor", "Status", "Obs", "Observação", "Nota", "Pergunta",
    "Resposta", "Sim", "Não", "Código", "Sigla", "Definição", "Descricao",
    "Indicador", "Meta", "Responsável", "Recurso", "Prazo"
  ];
  // keyword como PALAVRA inteira (\b): "ação" dentro de "informação" ou
  // "ano" dentro de "plano" não conta como vocabulário de cabeçalho.
  const hasKeyword = cells.some((c) => headerKeywords.some((k) => new RegExp(`\\b${k.toLowerCase()}\\b`).test(c.toLowerCase())));
  // Rótulos de coluna são CELULAS CURTAS (1-3 palavras). Células longas (frases
  // descritivas de dados, ex.: "Política Institucional de Informação(PIIUFLA)")
  // não são header mesmo começando com maiúscula — evita falso positivo.
  const allShortTitle = cells.every((c) => {
    const words = c.split(/\s+/).filter(Boolean);
    return words.length <= 3 && (/^[A-ZÀ-Ÿ][a-zà-ÿ]/.test(c) || /^[A-ZÀ-Ÿ\s]+$/.test(c));
  });
  return hasKeyword || allShortTitle;
}

async function checkTables(docxPath: string): Promise<GateResult> {
  try {
    const buffer = fs.readFileSync(docxPath);
    const zip = await JSZip.loadAsync(buffer);
    const xml = await zip.file('word/document.xml')?.async('string') ?? '';

    const tableRegex = /<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g;
    const tables = Array.from(xml.matchAll(tableRegex), (m) => m[0]);
    const totalTables = tables.length;
    const withHeader = tables.filter((t) => /<w:tblHeader\b/i.test(t)).length;

    if (totalTables === 0) {
      return { name: 'w:tblHeader (tabelas)', passed: true, errors: [], warnings: ['Sem tabelas no documento'] };
    }

    const missingTables = tables.filter((t) => !/<w:tblHeader\b/i.test(t));
    const genuinelyMissing: string[] = [];

    for (const tableXml of missingTables) {
      const rowMatches = Array.from(tableXml.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g), (m) => m[0]);
      const rowCount = rowMatches.length;
      if (rowCount === 1) continue;

      const firstRowText = extractRowText(rowMatches[0] || "");
      const secondRowText = rowCount >= 2 ? extractRowText(rowMatches[1]) : "";

      const firstIsTitle = looksLikeTitle(firstRowText);
      const secondIsHeader = looksLikeHeader(secondRowText);
      const firstIsHeader = looksLikeHeader(firstRowText);

      if ((firstIsTitle && secondIsHeader) || firstIsHeader) {
        genuinelyMissing.push(`Tabela (${rowCount} linhas): "${firstRowText.substring(0, 60)}"`);
      }
    }

    if (genuinelyMissing.length > 0) {
      return {
        name: 'w:tblHeader (tabelas)',
        passed: false,
        errors: [`${genuinelyMissing.length}/${totalTables} tabelas precisam de w:tblHeader`, ...genuinelyMissing],
        warnings: [],
      };
    }

    return {
      name: 'w:tblHeader (tabelas)',
      passed: true,
      errors: [],
      warnings: [`${withHeader}/${totalTables} tabelas com w:tblHeader; ${missingTables.length} sem header semântico (aceitável)`],
    };
  } catch (err) {
    return {
      name: 'w:tblHeader (tabelas)',
      passed: false,
      errors: [`Falha ao analisar tabelas: ${err instanceof Error ? err.message : String(err)}`],
      warnings: [],
    };
  }
}

async function checkPaginationGate(docxPath: string, pdfPath?: string, documentType?: DocumentType): Promise<GateResult> {
  const r = await validatePagination(docxPath, pdfPath, documentType ?? "dissertacao");
  return {
    name: 'UFLA-AMBIGUOUS-1 (paginação)',
    passed: r.isValid,
    errors: r.errors,
    warnings: r.warnings,
    meta: {
      declaredStart: r.declaredStart,
      firstVisiblePage: r.firstVisiblePage,
      firstVisibleValue: r.firstVisibleValue,
      totalPages: r.totalPages,
      preTextualPages: r.preTextualPages,
    },
  };
}

async function checkEquations(docxPath: string): Promise<GateResult> {
  const r = await validateEquations(docxPath);
  return {
    name: 'UFLA-023 (equações)',
    passed: r.isValid,
    errors: r.errors,
    warnings: r.warnings,
  };
}

function checkPdfPhysical(pdfPath: string): GateResult {
  if (!fs.existsSync(pdfPath)) {
    return { name: 'Físico PDF', passed: false, errors: [`PDF não encontrado: ${pdfPath}`], warnings: [] };
  }
  try {
    const buffer = fs.readFileSync(pdfPath);
    if (buffer.length < 5 || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      return { name: 'Físico PDF', passed: false, errors: [`PDF inválido (assinatura %PDF ausente): ${pdfPath}`], warnings: [] };
    }
  } catch (err) {
    return {
      name: 'Físico PDF',
      passed: false,
      errors: [`Falha ao ler PDF: ${err instanceof Error ? err.message : String(err)}`],
      warnings: [],
    };
  }
  return { name: 'Físico PDF', passed: true, errors: [], warnings: [] };
}

export async function runExpandedComplianceGate(
  docxPath: string,
  pdfPath?: string,
  documentType?: DocumentType,
): Promise<ExpandedAuditResult> {
  const [pretextual, textual, posttextual, referencesResult, citationsResult, figuresResult, sectionsResult, layoutResult, typographyResult, catalogCardResult, tocResult, ommlResult, documentStructureResult, tablesGate] = await Promise.all([
    auditPretextual(docxPath, documentType ?? 'dissertacao'),
    auditTextual(docxPath),
    auditPosttextual(docxPath),
    auditReferences(docxPath),
    auditCitations(docxPath),
    auditFigures(docxPath),
    auditSections(docxPath),
    validatePageLayout(docxPath),
    validateTypography(docxPath),
    validateCatalogCard(docxPath),
    validateToc(docxPath),
    validateOMML(docxPath),
    validateDocumentStructure(docxPath, documentType ?? 'dissertacao'),
    checkTables(docxPath),
  ]);

  const documentTypeValue = documentType ?? "dissertacao";
  const footersResult = await checkFooters(docxPath);
  const paginationResult = await checkPaginationGate(docxPath, pdfPath, documentType);
  const equationsResult = await checkEquations(docxPath);
  const pdfPhysicalResult = pdfPath
    ? checkPdfPhysical(pdfPath)
    : {
        name: 'Físico PDF',
        passed: false,
        errors: ['PDF não fornecido — validação física não executada; conformidade plena não pode ser aprovada.'],
        warnings: [],
      };
  const requiresCoverLayout = !['artigo', 'resumo_cpg', 'resumo_expandido_cpg', 'artigo_completo_cpg'].includes(documentTypeValue);
  const coverLayoutResult = !requiresCoverLayout
    ? {
        name: 'Capa/folha de rosto (layout físico)',
        passed: true,
        errors: [],
        warnings: ['Tipo sem capa/folha de rosto: layout físico de capa não aplicável.'],
      }
    : pdfPath
      ? await validateCoverLayout(pdfPath)
      : {
          name: 'Capa/folha de rosto (layout físico)',
          passed: false,
          errors: ['PDF não fornecido — layout físico da capa/folha de rosto não validado.'],
          warnings: [],
        };

  const allGaps: AuditGap[] = [
    ...pretextual.gaps,
    ...textual.gaps,
    ...posttextual.gaps,
    ...referencesResult.gaps,
    ...citationsResult.gaps,
    ...figuresResult.gaps,
    ...sectionsResult.gaps,
    ...validatorGaps(layoutResult, 'layout'),
    ...validatorGaps(typographyResult, 'tipografia'),
    ...validatorGaps(catalogCardResult, 'ficha catalográfica'),
    ...validatorGaps(tocResult, 'sumário'),
    ...validatorGaps(ommlResult, 'OMML'),
    ...validatorGaps(documentStructureResult, 'estrutura'),
    ...tablesGate.errors.map((e) => ({
      section: 'tabelas',
      rule: 'w:tblHeader',
      severity: 'major' as const,
      description: e,
      suggestion: 'Adicionar w:tblHeader nas tabelas com cabeçalho semântico.',
    })),
    ...footersResult.errors.map((e) => ({
      section: 'rodapés',
      rule: 'UFLA-044 (rodapés)',
      severity: 'major' as const,
      description: e,
      suggestion: 'Preservar notas em word/footnotes.xml e manter a paginação no cabeçalho.',
    })),
    ...paginationResult.errors.map((e) => ({
      section: 'paginacao',
      rule: 'UFLA-AMBIGUOUS-1 (paginação)',
      severity: 'major' as const,
      description: e,
      suggestion: 'Corrigir a numeração contínua (DECISION-010) e revalidar OOXML/PDF.',
    })),
    ...equationsResult.errors.map((e) => ({
      section: 'equacoes',
      rule: 'UFLA-023 (equações)',
      severity: 'major' as const,
      description: e,
      suggestion: 'Revisar as equações OMML e sua formatação.',
    })),
    ...pdfPhysicalResult.errors.map((e) => ({
      section: 'físico PDF',
      rule: 'Físico PDF',
      severity: 'major' as const,
      description: e,
      suggestion: 'Gerar o PDF renderizado pelo Word e executar a validação física.',
    })),
    ...coverLayoutResult.errors.map((e) => ({
      section: 'layout físico capa/folha de rosto',
      rule: 'UFLA-010/011 (layout físico)',
      severity: 'major' as const,
      description: e,
      suggestion: 'Ajustar espaçamentos/posição no template da capa e da folha de rosto.',
    })),
  ];

  const technical = {
    footers: footersResult.passed,
    tables: tablesGate.passed,
    pagination: paginationResult.passed,
    equations: equationsResult.passed,
    pdfPhysical: pdfPhysicalResult.passed,
    coverLayout: coverLayoutResult.passed,
    references: sectionPassed(referencesResult),
    citations: sectionPassed(citationsResult),
    figures: sectionPassed(figuresResult),
    sections: sectionPassed(sectionsResult),
    omml: validatorGaps(ommlResult, 'OMML').length === 0,
    citationsValidator: citationsResult.passed,
    referencesValidator: referencesResult.passed,
    sectionsValidator: sectionsResult.passed,
    figuresValidator: figuresResult.passed,
    tablesValidator: tablesGate.passed,
  };

  const criticalGaps = allGaps.filter((g) => g.severity === 'critical').length;
  const majorGaps = allGaps.filter((g) => g.severity === 'major').length;
  // Critical E major reprovam: falhas de layout físico/PDF, paginação, notas e
  // tabelas não podem ser rebaixadas a partir de um score parcial.
  const passed = criticalGaps === 0 && majorGaps === 0;
  const score = allGaps.length === 0 ? 100 : Math.max(0, 100 - allGaps.length * 10);
  const compliant = passed && allGaps.length === 0;

  const result: ExpandedAuditResult = {
    documentType: (documentType ?? 'dissertacao') as WorkType,
    preTextual: pretextual,
    textual,
    postTextual: posttextual,
    technical,
    gaps: allGaps,
    score,
    compliant,
  };

  try {
    writeHtmlReport(result, 'artifacts/ufla-compliance/audit-report.html');
  } catch {
    // non-blocking
  }

  return result;
}

interface FullComplianceResult {
  passed: boolean;
  gaps: string[];
  results: GateResult[];
}

export async function runFullComplianceGate(
  docxPath: string,
  pdfPath?: string,
  documentType?: DocumentType,
): Promise<FullComplianceResult> {
  const expanded = await runExpandedComplianceGate(docxPath, pdfPath, documentType);

  const results: GateResult[] = [
    { name: 'Pré-textuais', passed: expanded.preTextual.passed, errors: expanded.preTextual.gaps.map(g => g.description), warnings: [] },
    { name: 'Textuais', passed: expanded.textual.passed, errors: expanded.textual.gaps.map(g => g.description), warnings: [] },
    { name: 'Pós-textuais', passed: expanded.postTextual.passed, errors: expanded.postTextual.gaps.map(g => g.description), warnings: [] },
    { name: 'Referências', passed: expanded.technical.references, errors: expanded.gaps.filter(g => g.section === 'referências').map(g => g.description), warnings: [] },
    { name: 'Citações', passed: expanded.technical.citations, errors: expanded.gaps.filter(g => g.section === 'citações').map(g => g.description), warnings: [] },
    { name: 'Figuras', passed: expanded.technical.figures, errors: expanded.gaps.filter(g => g.section === 'figuras').map(g => g.description), warnings: [] },
    { name: 'Seções', passed: expanded.technical.sections, errors: expanded.gaps.filter(g => g.section === 'seções').map(g => g.description), warnings: [] },
    { name: 'Tabelas', passed: expanded.technical.tables, errors: expanded.gaps.filter(g => g.section === 'tabelas').map(g => g.description), warnings: [] },
    { name: 'Equações', passed: expanded.technical.equations, errors: expanded.gaps.filter(g => g.section === 'OMML' || g.section === 'equacoes').map(g => g.description), warnings: [] },
    { name: 'Rodapés/notas', passed: expanded.technical.footers, errors: expanded.gaps.filter(g => g.section === 'rodapés').map(g => g.description), warnings: [] },
    { name: 'Paginação', passed: expanded.technical.pagination, errors: expanded.gaps.filter(g => g.section === 'paginacao').map(g => g.description), warnings: [] },
    { name: 'Físico PDF', passed: expanded.technical.pdfPhysical, errors: expanded.gaps.filter(g => g.section === 'físico PDF').map(g => g.description), warnings: [] },
    { name: 'Layout físico (capa/folha de rosto)', passed: expanded.technical.coverLayout, errors: expanded.gaps.filter(g => g.section === 'layout físico capa/folha de rosto').map(g => g.description), warnings: [] },
  ];

  const gaps: string[] = [];
  for (const r of results) {
    if (!r.passed) gaps.push(`${r.name}: ${r.errors.join('; ')}`);
  }

  return { passed: gaps.length === 0, gaps, results };
}
