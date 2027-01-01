import {
  AlignmentType,
  BorderStyle,
  Document,
  FootnoteReferenceRun,
  HeadingLevel,
  ImageRun,
  InternalHyperlink,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import type { IParagraphOptions } from "docx";
import { BLACK as SHARED_BLACK, dedupeReferences, referenceRunToTextRun, sortReferencesByAuthorKey } from "./docx-shared";
import { DOCUMENT_STYLES } from "./docx-styles";
import { cleanMojibakeText, rawOmmlMarkerParagraph, splitParagraphs as coreSplitParagraphs, tableBordersForCaption, textRunsFromMarkup as coreTextRunsFromMarkup, hasText, detectCaption, tabbedTableBlock } from "./docx-render-core";
import {
  parseEditorContent,
  applyFieldContentSections,
  reportExportWarnings,
  buildFootnoteIdMap,
  buildFootnotes,
  type DocxGenerationInput,
  type EditorBlock,
} from "./export-docx";
import type { ImportedTable } from "./imported-tables";
import type { ImportedDocumentImage } from "./imported-images";
import { fitImageSize } from "./image-size";
import { CPG_RULES, UFLA_RULES, cmToTwip } from "./ufla-rules";
import { dedupeCpgAffiliations, splitCpgReferences, stripCpgForbiddenSections } from "./cpg-content-filter";
import { normalizeReferences } from "./references-normalizer";

const BLACK = SHARED_BLACK;
const BODY_SIZE = CPG_RULES.typography.bodyFontSizePt * 2;
const TITLE_SIZE = CPG_RULES.typography.titleFontSizePt * 2;
const SECTION_SIZE = CPG_RULES.typography.sectionTitleFontSizePt * 2;
const SUBSECTION_SIZE = CPG_RULES.typography.subsectionTitleFontSizePt * 2;
const SINGLE_LINE = UFLA_RULES.spacing.singleLineTwip;
const BODY_LINE = UFLA_RULES.spacing.bodyLineTwip;
const SIX_PT = UFLA_RULES.spacing.beforePrimaryTitleTwip / 2;
const TWELVE_PT = UFLA_RULES.spacing.beforePrimaryTitleTwip;
const ABSTRACT_INDENT = cmToTwip(CPG_RULES.typography.abstractSideIndentCm);
const BODY_FIRST_LINE = cmToTwip(CPG_RULES.typography.paragraphFirstLineCm);
const REFERENCE_HANGING = cmToTwip(CPG_RULES.typography.referenceHangingCm);

type CpgChild = Paragraph | Table;

interface RunOptions {
  bold?: boolean;
  italics?: boolean;
  size?: number;
  font?: string;
}

type DocxHeadingLevel = (typeof HeadingLevel)[keyof typeof HeadingLevel];

function run(text: string, options: RunOptions = {}): TextRun {
  return new TextRun({
    text: cleanMojibakeText(text),
    font: options.font ?? CPG_RULES.typography.fontFamily,
    size: options.size ?? BODY_SIZE,
    color: BLACK,
    bold: options.bold,
    italics: options.italics,
  });
}

function splitParagraphs(value: string): string[] {
  return coreSplitParagraphs(cleanMojibakeText(value))
    .map((line) => line.trim())
    .filter(Boolean);
}

function stripMarkup(value: string): string {
  return cleanMojibakeText(value).replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
}

function ensureTerminalPeriod(value: string): string {
  const text = cleanMojibakeText(value).trim();
  if (!text) return text;
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/**
 * O template CPG marca notas de rodapé com dígitos ASCII colados ao nome do
 * autor (ex.: "José Nascimento Junior4"). Sem a remoção, o dígito vaza como
 * texto órfão no DOCX final. Superíndices Unicode (¹²³⁴) são PRESERVADOS:
 * o próprio template os usa nas afiliações (P003–P005).
 */
function stripCpgFootnoteMarkers(value: string): string {
  return value.replace(/(\D)\d+(?=[\s;,]|$)/g, "$1").replace(/\s{2,}/g, " ").trim();
}

/**
 * O campo de autores do CPG separa os autores por vírgula no formulário
 * ("João da Silva Ferreira¹, Maria Santos²"), mas o template exige ponto e
 * vírgula + espaço ("João da Silva Ferreira¹; Maria Santos²") — P003–P005 e o
 * artefato oficial resumo-expandido-cpg.
 *
 * A conversão só acontece quando TODOS os segmentos terminam em marcador de
 * nota (¹²³⁴… ou dígito ASCII): assim "SILVA, JOAO" (formato ABNT
 * sobrenome, inicial) e "Ana, Bruno" (nomes separados por vírgula) passam
 * intactos — a vírgula deles não separa autores com nota.
 */
function normalizeCpgAuthorSeparators(value: string): string {
  const parts = value
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length < 2) return value.trim();
  const markerAtEnd = /[\u00B9\u00B2\u00B3\u2070\u2074-\u2079]|\d$/;
  if (!parts.every((part) => markerAtEnd.test(part))) return value.trim();
  return parts.join("; ");
}

function cpgAuthorText(value: string): string {
  return normalizeCpgAuthorSeparators(stripCpgFootnoteMarkers(cleanMojibakeText(value)));
}

let activeCpgFootnoteIdMap: ReadonlyMap<number, number> | null = null;

function footnoteMarkerIds(blocks: EditorBlock[]): number[] {
  const ids = new Set<number>();
  for (const block of blocks) {
    for (const match of block.text.matchAll(/\[\^(\d+)\]/g)) {
      ids.add(Number(match[1]));
    }
  }
  return [...ids];
}

function textRunsFromMarkup(
  text: string,
  size = BODY_SIZE,
  font = CPG_RULES.typography.fontFamily,
): Array<TextRun | InternalHyperlink | FootnoteReferenceRun> {
  const cleaned = cleanMojibakeText(text);
  const idMap = activeCpgFootnoteIdMap;
  if (!idMap || !/\[\^\d+\]/.test(cleaned)) {
    return coreTextRunsFromMarkup(cleaned, size, font);
  }
  const runs: Array<TextRun | InternalHyperlink | FootnoteReferenceRun> = [];
  for (const segment of cleaned.split(/(\[\^\d+\])/)) {
    if (!segment) continue;
    const marker = /^\[\^(\d+)\]$/.exec(segment);
    if (marker) {
      const assignedId = idMap.get(Number(marker[1]));
      if (assignedId !== undefined) runs.push(new FootnoteReferenceRun(assignedId));
      continue;
    }
    runs.push(...coreTextRunsFromMarkup(segment, size, font));
  }
  return runs.length ? runs : [run("", { size, font })];
}

function paragraph(text: string, options: Partial<IParagraphOptions> = {}): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.BOTH,
    spacing: { before: SIX_PT, after: 0, line: SINGLE_LINE },
    indent: { firstLine: BODY_FIRST_LINE },
    children: textRunsFromMarkup(text || " "),
    ...options,
  });
}

function titleParagraph(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: TWELVE_PT, after: TWELVE_PT, line: SINGLE_LINE },
    children: [run(cleanMojibakeText(text || "Titulo do trabalho"), { bold: true, size: TITLE_SIZE })],
  });
}

function centered(
  text: string,
  bold = false,
  size = BODY_SIZE,
  font: string = CPG_RULES.typography.fontFamily,
  spacing: NonNullable<IParagraphOptions["spacing"]> = { after: TWELVE_PT, line: SINGLE_LINE },
): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing,
    children: [run(cleanMojibakeText(text), { bold, size, font })],
  });
}

function affiliationParagraphs(value: string, workType?: string): Paragraph[] {
  // Template CPG: afiliações com espaço simples em resumo expandido e artigo
  // completo (P003–P005); apenas resumo simples (resumo_cpg) usa 1,5 (P003–P007).
  const affiliationLine = workType === "resumo_cpg" ? BODY_LINE : SINGLE_LINE;
  return splitParagraphs(dedupeCpgAffiliations(value)).map((line_) =>
    centered(line_, false, BODY_SIZE, CPG_RULES.typography.fontFamily, { after: 0, line: affiliationLine }),
  );
}

function emailParagraph(value: string): Paragraph[] {
  if (!hasText(value)) return [];
  return [
    centered(value, false, CPG_RULES.typography.emailFontSizePt * 2, CPG_RULES.typography.emailFontFamily, {
      before: SIX_PT,
      after: SIX_PT,
      line: SINGLE_LINE,
    }),
  ];
}

function insetLabeledParagraph(label: string, text: string, separator: "." | ":" = ".", normalizeTerminalPeriod = false): Paragraph[] {
  if (!hasText(text)) return [];
  const normalizedText = normalizeTerminalPeriod ? ensureTerminalPeriod(text) : text;
  return splitParagraphs(normalizedText).map(
    (line, index) =>
      new Paragraph({
        alignment: AlignmentType.BOTH,
        spacing: { before: SIX_PT, after: 0, line: UFLA_RULES.spacing.singleLineTwip },
        indent: { left: ABSTRACT_INDENT, right: ABSTRACT_INDENT, firstLine: 0 },
        children:
          index === 0
            ? [run(`${label}${separator} `, { bold: true, italics: true }), ...textRunsFromMarkup(line)]
            : textRunsFromMarkup(line),
      }),
  );
}

const SECTION_TITLE_HANGING_TWIP = cmToTwip(0.635);

function sectionTitle(text: string, level: DocxHeadingLevel = HeadingLevel.HEADING_1): Paragraph {
  return new Paragraph({
    heading: level,
    alignment: AlignmentType.LEFT,
    spacing: { before: TWELVE_PT, after: 0, line: SINGLE_LINE },
    indent: level === HeadingLevel.HEADING_1
      ? { left: SECTION_TITLE_HANGING_TWIP, hanging: SECTION_TITLE_HANGING_TWIP }
      : undefined,
    children: [
      run(cleanMojibakeText(text), {
        bold: level !== HeadingLevel.HEADING_3,
        size: level === HeadingLevel.HEADING_1 ? SECTION_SIZE : SUBSECTION_SIZE,
      }),
    ],
  });
}

function cpgCaptionParagraph(text: string, tableCaption: boolean): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: SIX_PT, after: SIX_PT, line: SINGLE_LINE },
    indent: { left: ABSTRACT_INDENT, right: ABSTRACT_INDENT },
    children: [
      run(cleanMojibakeText(text), {
        bold: true,
        size: CPG_RULES.typography.captionFontSizePt * 2,
        font: CPG_RULES.typography.captionFontFamily,
      }),
    ],
    ...(tableCaption ? {} : {}),
  });
}

/**
 * Fonte de quadro/tabela/ilustração no CPG: Helvetica 10 pt, centralizada,
 * mesmo recuo lateral das legendas (template CPG, P006–P009).
 */
function cpgSourceParagraph(text: string): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: SIX_PT, after: SIX_PT, line: SINGLE_LINE },
    indent: { left: ABSTRACT_INDENT, right: ABSTRACT_INDENT },
    children: [
      run(cleanMojibakeText(text), {
        size: CPG_RULES.typography.captionFontSizePt * 2,
        font: CPG_RULES.typography.captionFontFamily,
      }),
    ],
  });
}

function isCaption(text: string): "figure" | "table" | null {
  const result = detectCaption(cleanMojibakeText(text).trim());
  if (!result) return null;
  return result.kind === "table" ? "table" : "figure";
}

function splitTableRow(line: string): string[] {
  const trimmed = cleanMojibakeText(line).trim();
  if (/^\|?\s*[-:]+(?:\s*\|\s*[-:]+)+\s*\|?$/.test(trimmed)) return [];
  if (trimmed.includes("|")) {
    return trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim()).filter(Boolean);
  }
  if (trimmed.includes("\t")) return trimmed.split("\t").map((cell) => cell.trim()).filter(Boolean);
  if (/ {2,}/.test(trimmed)) return trimmed.split(/ {2,}/).map((cell) => cell.trim()).filter(Boolean);
  return [trimmed];
}

function tableFromBlock(block: EditorBlock): Table {
  const rows = block.text
    .split(/\r?\n/)
    .map(splitTableRow)
    .filter((row) => row.length > 0);
  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: cpgTableBorders(),
    rows: rows.map((row, rowIndex) =>
      new TableRow({
        ...(rowIndex === 0 ? { tableHeader: true } : {}),
        children: Array.from({ length: columnCount }, (_, cellIndex) =>
          new TableCell({
            width: { size: Math.floor(100 / columnCount), type: WidthType.PERCENTAGE },
            margins: { top: 80, bottom: 80, left: 80, right: 80 },
            children: [
              new Paragraph({
                // Template CPG: células centralizadas (como cpgImportedTableParagraph).
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0, line: SINGLE_LINE },
                children: [run(row[cellIndex] ?? "", { bold: rowIndex === 0 })],
              }),
            ],
          }),
        ),
      }),
    ),
  });
}

/**
 * Bordas CPG por rótulo da legenda (Manual UFLA §3.2.10): `Tabela <n>` fica
 * aberta lateralmente com traço duplo em topo/rodapé; `Quadro <n>` ou tabela
 * sem rótulo reconhecível fica fechada (traço simples em todos os lados).
 */
const CPG_TABLE_BORDER_SOLID = { style: BorderStyle.SINGLE, size: 4, color: BLACK };

function cpgTableBorders(caption?: string) {
  return tableBordersForCaption(caption ?? "", "auto", CPG_TABLE_BORDER_SOLID);
}

function cpgImportedTableParagraph(table: ImportedTable | undefined): CpgChild[] {
  if (!table || !table.rows.length) return [];

  const caption = table.caption ? cleanMojibakeText(table.caption).trim() : "";
  const result: CpgChild[] = [];

  if (caption) {
    const sourceMatch = caption.match(/^(.*?)(\s*Fonte:.*)$/is);
    if (sourceMatch) {
      result.push(cpgCaptionParagraph(sourceMatch[1].trim(), true));
      result.push(cpgSourceParagraph(sourceMatch[2].trim()));
    } else {
      result.push(cpgCaptionParagraph(caption, true));
    }
  }

  const columnCount = Math.max(1, ...table.rows.map((row) => row.length));
  const columnWidth = Math.max(1, Math.floor(100 / columnCount));

  result.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: cpgTableBorders(caption),
      rows: table.rows.map((row, rowIndex) =>
        new TableRow({
          ...(rowIndex === 0 ? { tableHeader: true } : {}),
          children: Array.from(
            { length: columnCount },
            (_, cellIndex) =>
              new TableCell({
                width: { size: columnWidth, type: WidthType.PERCENTAGE },
                margins: { top: 40, bottom: 40, left: 80, right: 80 },
                children: [
                  new Paragraph({
                    // Template CPG: células de quadro/tabela centralizadas.
                    alignment: AlignmentType.CENTER,
                    spacing: { line: SINGLE_LINE, after: 0 },
                    children: [run(row[cellIndex]?.text ?? "", { bold: rowIndex === 0 })],
                  }),
                ],
              }),
          ),
        }),
      ),
    }),
  );

  return result;
}

function cpgImportedImageParagraph(
  image: ImportedDocumentImage | undefined,
  markerText?: string,
): Paragraph[] {
  if (!image?.data?.byteLength) {
    // Marcador stale não pode sumir: emite placeholder visível com o id.
    const id = markerText?.trim() ? ` (id: ${markerText.trim()})` : "";
    return [
      new Paragraph({
        alignment: AlignmentType.BOTH,
        spacing: { before: SIX_PT, after: 0, line: SINGLE_LINE },
        indent: { firstLine: BODY_FIRST_LINE },
        children: [
          run(
            `[Imagem importada: dados originais indisponíveis${id} — reinsira manualmente esta imagem no documento final]`,
          ),
        ],
      }),
    ];
  }

  const caption = image.caption ? cleanMojibakeText(image.caption).trim() : "";
  const result: Paragraph[] = [];
  // Proporção ORIGINAL da ilustração (Manual UFLA §3.2.9): usa as dimensões
  // declaradas ou, na falta, lê os cabeçalhos PNG/JPEG/GIF dos próprios bytes.
  const size = fitImageSize(image, image.data);

  // No modelo CPG a legenda vem ACIMA da ilustração.
  if (caption) result.push(cpgCaptionParagraph(caption, false));

  result.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: SIX_PT, after: SIX_PT, line: SINGLE_LINE },
      children: [
        new ImageRun({
          data: image.data,
          transformation: {
            width: size.width,
            height: size.height,
          },
          altText: {
            title: caption || image.fileName || image.id,
            description: image.source || "Imagem importada do documento original (NBR 17225)",
            name: image.fileName || image.id,
          },
        }),
      ],
    }),
  );

  const imageSource = typeof image.source === "string" ? image.source : "";
  if (hasText(imageSource)) result.push(cpgSourceParagraph(imageSource));

  return result;
}

function blockToParagraph(block: EditorBlock, firstParagraphInSection: boolean, importedTables: ImportedTable[] = [], importedImages: ImportedDocumentImage[] = []): CpgChild[] {
  if (block.type === "heading1") return [sectionTitle(block.text, HeadingLevel.HEADING_1)];
  if (block.type === "heading2") return [sectionTitle(block.text, HeadingLevel.HEADING_2)];
  if (block.type === "heading3") return [sectionTitle(block.text, HeadingLevel.HEADING_3)];
  if (block.type === "longQuote") {
    return [
      new Paragraph({
        alignment: AlignmentType.BOTH,
        spacing: { before: SIX_PT, after: 0, line: SINGLE_LINE },
        indent: { left: UFLA_RULES.typography.longQuoteLeftIndentTwip, firstLine: 0 },
        children: textRunsFromMarkup(block.text, UFLA_RULES.typography.longQuoteFontSizePt * 2),
      }),
    ];
  }
  if (block.type === "scheduleTable" || block.type === "plainScheduleTable" || block.type === "markdownTable") {
    return [tableFromBlock(block)];
  }

  if (block.type === "tabbedTable") {
    return tabbedTableBlock(block.text, {
      font: CPG_RULES.typography.fontFamily,
      bodySize: BODY_SIZE,
      captionRenderer: (text, kind) => cpgCaptionParagraph(text, kind === "table"),
      borders: "auto",
      // Template CPG: células centralizadas e fonte em Helvetica 10 pt.
      cellAlignment: "center",
      sourceFont: CPG_RULES.typography.captionFontFamily,
      sourceAlignment: "center",
    });
  }

  if (block.type === "importedTable") {
    const table = importedTables.find((item) => item.id === block.text);
    return cpgImportedTableParagraph(table);
  }

  if (block.type === "importedImage") {
    return cpgImportedImageParagraph(
      importedImages.find((image) => image.id === block.text),
      block.text,
    );
  }

  if (block.type === "source") {
    return [cpgSourceParagraph(block.text)];
  }

  if (block.type === "equation") {
    return [rawOmmlMarkerParagraph(block.text, block.ommlXml)];
  }

  const caption = isCaption(block.text);
  if (caption) return [cpgCaptionParagraph(block.text, caption === "table")];

  if (/^Fonte\s*:/i.test(block.text)) {
    return [cpgSourceParagraph(block.text)];
  }

  return [
    paragraph(block.text, {
      indent: { firstLine: firstParagraphInSection ? 0 : BODY_FIRST_LINE },
    }),
  ];
}

function isReferenceTitleNoise(text: string): boolean {
  const normalized = cleanMojibakeText(text).trim().toUpperCase();
  return /^(REFERENCIAS|REFERÊNCIAS|BIBLIOGRÁFICAS|BIBLIOGRAFICAS)$/.test(normalized);
}

function referenceTitleFor(references: string[]): string {
  const upper = references.map((r) => cleanMojibakeText(r).trim().toUpperCase());
  const hasRef = upper.some((r) => /^(REFERENCIAS|REFERÊNCIAS)$/.test(r));
  const hasBiblio = upper.some((r) => /^(BIBLIOGRÁFICAS|BIBLIOGRAFICAS)$/.test(r));
  if (hasRef && hasBiblio) return "REFERÊNCIAS BIBLIOGRÁFICAS";
  if (hasBiblio) return "REFERÊNCIAS BIBLIOGRÁFICAS";
  return "REFERÊNCIAS";
}

function filterReferenceNoise(reference: string): boolean {
  return !isReferenceTitleNoise(reference);
}

function referenceParagraphs(references: string[], editorReferenceTitle?: string): CpgChild[] {
  const cleanReferences = references
    .map((item) => stripMarkup(item).trim())
    .filter(Boolean)
    .filter(filterReferenceNoise);
  if (!cleanReferences.length) return [];

  const title = cleanMojibakeText(editorReferenceTitle || referenceTitleFor(references)).trim() || "REFERÊNCIAS";
  const normalized = normalizeReferences(cleanReferences).filter((reference) => reference.text.trim().length > 0);
  const normalizedReferences = sortReferencesByAuthorKey(dedupeReferences(normalized));

  return [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { before: TWELVE_PT, after: 0, line: SINGLE_LINE },
      children: [
        run(title, { bold: true, size: SECTION_SIZE }),
      ],
    }),
    ...normalizedReferences.map(
      (reference) =>
        new Paragraph({
          alignment: AlignmentType.LEFT,
          // Espaçamento idêntico ao das referências da dissertação (buildReferences):
          // linha simples + w:after=240 (12 pt) entre referências — o CPG vinha com
          // after: 0, divergindo do tratamento unificado de NBR 6023 no projeto.
          spacing: { before: SIX_PT, after: SINGLE_LINE, line: SINGLE_LINE },
          indent: {
            left: REFERENCE_HANGING,
            hanging: REFERENCE_HANGING,
          },
          children: reference.runs.length
            ? reference.runs.map((item) =>
                // Regra exclusiva do template CPG: títulos das obras sem negrito,
                // mantendo itálico. UFLA/ABNT usa o destaque do normalizador.
                referenceRunToTextRun({ ...item, bold: false }, CPG_RULES.typography.fontFamily, BODY_SIZE),
              )
            : [referenceRunToTextRun({ text: reference.text || " ", bold: false }, CPG_RULES.typography.fontFamily, BODY_SIZE)],
        }),
    ),
  ];
}

function compactFirstPage(children: CpgChild[]): CpgChild[] {
  const firstContentIndex = children.findIndex((child) => JSON.stringify(child).includes("w:t"));
  return firstContentIndex > 0 ? children.slice(firstContentIndex) : children;
}

function cpgResumoChildren(input: DocxGenerationInput): CpgChild[] {
  const isResumoSimples = input.fields.workType === "resumo_cpg";
  const appliedFields = applyFieldContentSections(input.fields, [], "cpg-resumo");
  reportExportWarnings(appliedFields.warnings, input.onWarning);
  return compactFirstPage([
    titleParagraph(input.fields.title),
    centered(cpgAuthorText(input.fields.author || "Autores"), true),
    ...affiliationParagraphs(input.fields.program, input.fields.workType),
    ...emailParagraph(input.fields.course),
    ...(isResumoSimples
      ? [
          ...(hasText(input.fields.resumo)
            ? insetLabeledParagraph("Resumo", input.fields.resumo, ".")
            : []),
          ...(hasText(input.fields.palavrasChave)
            ? insetLabeledParagraph("Palavras-chave", input.fields.palavrasChave, ":", true)
            : []),
        ]
      : [
          ...(hasText(input.fields.abstractText)
            ? insetLabeledParagraph("Abstract", input.fields.abstractText, ".")
            : []),
          ...(hasText(input.fields.keywords)
            ? insetLabeledParagraph("Keywords", input.fields.keywords, ":", true)
            : []),
          ...(hasText(input.fields.resumo)
            ? insetLabeledParagraph("Resumo", input.fields.resumo, ".")
            : []),
          ...(hasText(input.fields.palavrasChave)
            ? insetLabeledParagraph("Palavras-chave", input.fields.palavrasChave, ":", true)
            : []),
        ]),
    ...(hasText(input.fields.agradecimentos)
      ? [
          sectionTitle("Agradecimentos"),
          ...splitParagraphs(input.fields.agradecimentos).map((line) =>
            paragraph(line, { indent: { firstLine: 0 } }),
          ),
        ]
      : []),
  ]);
}

function cpgFullChildren(input: DocxGenerationInput): {
  children: CpgChild[];
  footnotes: Record<string, { children: Paragraph[] }>;
} {
  const sanitizedEditorText = stripCpgForbiddenSections(input.editorText);
  const parsedBlocks = parseEditorContent(sanitizedEditorText);
  const footnoteDefinitions = parsedBlocks.filter((block) => block.type === "footnoteDefinition");
  const blocks = parsedBlocks.filter((block) => block.type !== "footnoteDefinition");
  const { bodyBlocks, referenceTitle, references: editorReferences } = splitCpgReferences(blocks);
  const footnoteIdMap = buildFootnoteIdMap(footnoteDefinitions);
  activeCpgFootnoteIdMap = footnoteIdMap;
  const appliedFields = applyFieldContentSections(input.fields, bodyBlocks, "cpg-full");
  const warnings = [...appliedFields.warnings];
  const definedFootnoteIds = new Set(footnoteIdMap.keys());
  const missingFootnoteIds = footnoteMarkerIds(appliedFields.blocks).filter((id) => !definedFootnoteIds.has(id));
  for (const id of missingFootnoteIds) {
    warnings.push(`Nota de rodapé [^${id}] sem definição correspondente; chamada removida do DOCX CPG.`);
  }
  reportExportWarnings(warnings, input.onWarning);
  const references = [
    ...splitParagraphs(input.fields.referencias),
    ...editorReferences,
  ];
  let firstParagraphInSection = true;

  const children = compactFirstPage([
    titleParagraph(input.fields.title),
    centered(cpgAuthorText(input.fields.author || "Autores"), true),
    ...affiliationParagraphs(input.fields.program, input.fields.workType),
    ...emailParagraph(input.fields.course),
    ...insetLabeledParagraph("Abstract", input.fields.abstractText, "."),
    ...insetLabeledParagraph("Keywords", input.fields.keywords, ":", true),
    ...insetLabeledParagraph("Resumo", input.fields.resumo, "."),
    ...insetLabeledParagraph("Palavras-chave", input.fields.palavrasChave, ":", true),
    ...appliedFields.blocks.flatMap((block) => {
      if (block.type === "heading1" || block.type === "heading2" || block.type === "heading3") {
        firstParagraphInSection = true;
        return blockToParagraph(block, true, input.importedTables ?? [], input.importedImages ?? []);
      }

      const paragraphs = blockToParagraph(block, firstParagraphInSection, input.importedTables ?? [], input.importedImages ?? []);
      if (block.type === "paragraph") firstParagraphInSection = false;
      return paragraphs;
    }),
    ...referenceParagraphs(references, referenceTitle),
  ]);
  return { children, footnotes: buildFootnotes(footnoteDefinitions, footnoteIdMap) };
}

function createCpgDocument(input: DocxGenerationInput): Document {
  const isResumo = input.fields.workType === "resumo_cpg";
  let children: CpgChild[];
  let footnotes: Record<string, { children: Paragraph[] }> = {};

  if (isResumo) {
    children = cpgResumoChildren(input);
  } else {
    const full = cpgFullChildren(input);
    children = full.children;
    footnotes = full.footnotes;
  }
  activeCpgFootnoteIdMap = null;

  return new Document({
    creator: "UFLA DOCX Academico",
    title: input.fields.title || "Trabalho CPG UFLA",
    description: "Documento CPG/UFLA conforme modelo do Congresso de Pós-Graduação.",
    features: {
      updateFields: true,
    },
    styles: DOCUMENT_STYLES,
    ...(Object.keys(footnotes).length ? { footnotes } : {}),
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.PORTRAIT,
              width: UFLA_RULES.page.widthTwip,
              height: UFLA_RULES.page.heightTwip,
            },
            margin: {
              top: CPG_RULES.margins.topTwip,
              bottom: CPG_RULES.margins.bottomTwip,
              left: CPG_RULES.margins.leftTwip,
              right: CPG_RULES.margins.rightTwip,
            },
          },
          verticalAlign: VerticalAlign.TOP,
        },
        children,
      },
    ],
  });
}

export async function generateCpgDocxBlob(input: DocxGenerationInput): Promise<Blob> {
  // SEM clearRawOmmlRegistry(): marcadores OMML únicos por geração, consumidos
  // pelo patch pós-Packer (A4 do checklist-14).
  return Packer.toBlob(createCpgDocument(input));
}
