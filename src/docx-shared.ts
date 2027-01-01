import { AlignmentType, BorderStyle, Header, ImageRun, PageBreak, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { IParagraphOptions } from "docx";
import type { DocxLogoAsset } from "./export-docx";
import { UFLA_RULES } from "./ufla-rules";
import { cleanMojibakeText } from "./docx-render-core";
import type { NormalizedReference, ReferenceRun } from "./references-normalizer";

export const BLACK = "000000";
export const BODY_SIZE = UFLA_RULES.typography.bodyFontSizePt * 2;
export const TITLE_SIZE = UFLA_RULES.typography.coverTitleFontSizePt * 2;
export const AUTHOR_SIZE = UFLA_RULES.typography.coverAuthorFontSizePt * 2;
export const SINGLE_LINE = UFLA_RULES.spacing.singleLineTwip;
export const ONE_AND_HALF_LINE = UFLA_RULES.spacing.bodyLineTwip;

export function pageMargins() {
  return {
    top: UFLA_RULES.margins.topTwip,
    left: UFLA_RULES.margins.leftTwip,
    bottom: UFLA_RULES.margins.bottomTwip,
    right: UFLA_RULES.margins.rightTwip,
    header: UFLA_RULES.header.distanceFromTopTwip,
    footer: UFLA_RULES.footer.distanceFromBottomTwip,
  };
}

export function run(text: string, bold = false, size = BODY_SIZE): TextRun {
  return new TextRun({ text, bold, size, font: UFLA_RULES.typography.fontFamily, color: BLACK });
}

export function paragraph(text: string, options: Partial<IParagraphOptions> = {}): Paragraph {
  return new Paragraph({
    style: "ufla_corpo_texto",
    alignment: AlignmentType.BOTH,
    spacing: { line: ONE_AND_HALF_LINE, after: UFLA_RULES.spacing.afterParagraphTwip },
    indent: { firstLine: UFLA_RULES.typography.paragraphFirstLineTwip },
    children: [run(text || " ")],
    ...options,
  });
}

export function centered(text: string, bold = false, size = BODY_SIZE, before = 0, after = 240, pageBreakBefore = false, style?: string): Paragraph {
  return new Paragraph({
    ...(style ? { style } : {}),
    alignment: AlignmentType.CENTER,
    spacing: { before, after, line: SINGLE_LINE },
    pageBreakBefore,
    children: [run(text || " ", bold, size)],
  });
}

export function pageBreak(): Paragraph {
  return new Paragraph({ children: [new PageBreak()] });
}

export function unnumberedTitle(text: string, pageBreakBefore = false): Paragraph {
  return centered(text.toUpperCase(), true, BODY_SIZE, 240, 240, pageBreakBefore, "ufla_titulo_sem_indicativo");
}

export function logoParagraph(logo?: DocxLogoAsset): Paragraph[] {
  if (!logo) return [centered("UNIVERSIDADE FEDERAL DE LAVRAS", true, AUTHOR_SIZE, 0, 0)];

  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 0 },
      children: [
        new ImageRun({
          data: logo.data,
          transformation: { width: logo.width ?? 265, height: logo.height ?? 108 },
          altText: { title: "Logo UFLA", description: "Universidade Federal de Lavras", name: "Logo UFLA" },
        }),
      ],
    }),
    centered("UNIVERSIDADE FEDERAL DE LAVRAS", true, AUTHOR_SIZE, 0, 0),
  ];
}

export function pageNumberHeader(): Header {
  return new Header({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ children: [PageNumber.CURRENT], font: UFLA_RULES.typography.fontFamily, size: UFLA_RULES.typography.pageNumberFontSizePt * 2, color: BLACK })],
      }),
    ],
  });
}

/**
 * C8 — única cópia de referenceRunToTextRun: TextRun de referência ABNT.
 * Os exportadores passam a fonte/tamanho do seu tipo (UFLA ou CPG);
 * o padrão é o corpo UFLA (equivalente às cópias antigas de cada exportador).
 * O destaque em negrito vem do normalizador de referências e respeita
 * UFLA_RULES.references.highlight; o fluxo CPG zera bold nos próprios runs.
 */
export function referenceRunToTextRun(
  referenceRun: ReferenceRun,
  font: string = UFLA_RULES.typography.fontFamily,
  size: number = BODY_SIZE,
): TextRun {
  return new TextRun({
    text: cleanMojibakeText(referenceRun.text),
    bold: UFLA_RULES.references.highlight === "bold" ? referenceRun.bold : false,
    italics: referenceRun.italics,
    font,
    size,
    color: BLACK,
  });
}

/** Chave de ordenação ABNT: sobrenome (texto antes da 1ª vírgula). */
export function getAuthorKey(ref: NormalizedReference): string {
  const text = ref.text.trim();
  const commaIndex = text.indexOf(",");
  if (commaIndex > 0) return text.substring(0, commaIndex).trim();
  const firstSpace = text.search(/\s/);
  return firstSpace > 0 ? text.substring(0, firstSpace) : text;
}

/** Deduplica referências por texto normalizado (sem acento/maiúsculas). */
export function dedupeReferences(normalized: NormalizedReference[]): NormalizedReference[] {
  const seen = new Set<string>();
  return normalized.filter((ref) => {
    const key = ref.text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().trim();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Ordena referências alfabeticamente pela chave ABNT (getAuthorKey). */
export function sortReferencesByAuthorKey(normalized: NormalizedReference[]): NormalizedReference[] {
  return [...normalized].sort((a, b) => {
    const byKey = getAuthorKey(a).localeCompare(getAuthorKey(b), "pt-BR", { sensitivity: "base" });
    if (byKey !== 0) return byKey;
    // Desempate pelo texto completo: referências do mesmo autor também entram em
    // ordem alfabética (Manual UFLA §5 / NBR 6033 — "as referências devem ser
    // apresentadas em ordem alfabética").
    return a.text.localeCompare(b.text, "pt-BR", { sensitivity: "base" });
  });
}

export interface IbgeTableOptions {
  headerLabels: string[];
  rows: string[][];
  columnWidths?: number[];
}

export const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };

function normalizeIbgeHeaders(options: IbgeTableOptions): string[] {
  if (options.headerLabels.length) return options.headerLabels;
  return [];
}

function normalizeColumnWidths(columnCount: number, columnWidths?: number[]): number[] {
  if (columnWidths?.length === columnCount && columnWidths.every((width) => Number.isFinite(width) && width > 0)) {
    return columnWidths;
  }

  return Array.from({ length: columnCount }, () => Math.floor(100 / columnCount));
}

export function ibgeTable(options: IbgeTableOptions): Table {
  const headerLabels = normalizeIbgeHeaders(options);
  const columnCount = headerLabels.length || Math.max(1, ...options.rows.map((row) => row.length));
  const widths = normalizeColumnWidths(columnCount, options.columnWidths);

  const tableRows: TableRow[] = [];
  if (headerLabels.length) {
    tableRows.push(new TableRow({
      tableHeader: true,
      children: headerLabels.map(
        (label, index) =>
          new TableCell({
            width: { size: widths[index], type: WidthType.PERCENTAGE },
            shading: { fill: "EDF1F7" },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [new Paragraph({ children: [new TextRun({ text: cleanMojibakeText(label), bold: true, font: UFLA_RULES.typography.fontFamily, size: BODY_SIZE, color: BLACK })] })],
          }),
      ),
    }));
  }

  for (const row of options.rows) {
    const cells = Array.from({ length: columnCount }, (_, index) => row[index] ?? "");
    tableRows.push(new TableRow({
      children: cells.map(
        (cellText) =>
          new TableCell({
            width: { size: 100 / columnCount, type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [new Paragraph({ children: [new TextRun({ text: cleanMojibakeText(cellText), font: UFLA_RULES.typography.fontFamily, size: BODY_SIZE, color: BLACK })] })],
          }),
      ),
    }));
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.DOUBLE, size: 4, color: BLACK },
      bottom: { style: BorderStyle.DOUBLE, size: 4, color: BLACK },
      left: NO_BORDER,
      right: NO_BORDER,
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: BLACK },
      insideVertical: NO_BORDER,
    },
    rows: tableRows,
  });
}
