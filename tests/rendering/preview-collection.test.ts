import { describe, expect, it } from "vitest";
import { ACADEMIC_PRODUCTION_TYPE_IDS } from "../../src/academic-production-types";
import { templateForWorkType } from "../../src/document-template";
import { buildPreviewHtml } from "../../src/preview-html";
import { emptyAcademicFields, type AcademicFields } from "../../src/ufla-rules";

describe("C-03: preview dos 8 formatos da Coleção alinhado ao exportador de artigo", () => {
  it.each(ACADEMIC_PRODUCTION_TYPE_IDS)(
    "%s usa template artigo no preview e no exportador, sem capa/folha/sumário",
    (workType) => {
      const fields: AcademicFields = {
        ...emptyAcademicFields(),
        workType,
        author: "Maria Silva",
        title: "Qualidade do cafe no sul de Minas",
        resumo: "Resumo do trabalho.",
        palavrasChave: "cafe; qualidade",
        abstractText: "Abstract text.",
        keywords: "coffee; quality",
        referencias: "SILVA, M. Qualidade do cafe. Lavras: UFLA, 2024.",
        introducao: "MARCADOR_INTRO_COLECAO",
        anexos: "MARCADOR_ANEXO_COLECAO",
      };

      const html = buildPreviewHtml({
        fields,
        editorText: "# Outra secao\nTexto comum.",
      });

      expect(templateForWorkType(workType).id, workType).toBe("artigo");
      expect(html).toContain('data-template="article"');
      expect(html).toContain(`data-work-type="${workType}"`);
      expect(html).not.toContain("preview-cover");
      expect(html).not.toContain("preview-title-page");
      expect(html).not.toContain("SUMÁRIO");
      expect(html).toContain("MARCADOR_INTRO_COLECAO");
      expect(html).toContain("MARCADOR_ANEXO_COLECAO");
    },
  );
});
