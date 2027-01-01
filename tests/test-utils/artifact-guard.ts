import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Describe que FALHA EXPLICITAMENTE quando algum artefato obrigatório de
 * artifacts/ não existe. Não há skip silencioso: ausência de evidência não
 * pode ser confundida com aprovação.
 *
 * @param name nome do describe (mesmo contrato do vitest)
 * @param requiredArtifacts caminhos relativos a artifacts/
 *   (ex.: "ufla-compliance/rendered-analysis.json")
 * @param fn callback do describe
 */
export function describeWithArtifacts(
  name: string,
  requiredArtifacts: string[],
  fn: () => void,
): void {
  const missing = requiredArtifacts.filter(
    (rel) => !existsSync(new URL(`../../artifacts/${rel}`, import.meta.url)),
  );
  const optionalArtifacts = process.env.UFLA_CI_OPTIONAL_ARTIFACTS === "1";
  if (missing.length > 0) {
    if (optionalArtifacts) {
      describe.skip(
        `${name} [requer runner self-hosted com Word; artifacts ausentes: ${missing.join(", ")}]`,
        () => {
          it("verificação de artefatos adiada para runner com Word", () => {
            expect(missing).toEqual([]);
          });
        },
      );
      return;
    }
    describe(name, () => {
      it("falha explícita: artefatos obrigatórios ausentes", () => {
        expect(
          missing,
          `Artefatos obrigatórios ausentes: ${missing.join(", ")}. ` +
            "Rode o pipeline oficial (npm run ufla:audit) nesta máquina com Word; esta suíte não aprova sem evidência.",
        ).toEqual([]);
      });
    });
    return;
  }
  describe(name, fn);
}
