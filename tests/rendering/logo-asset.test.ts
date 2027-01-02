import { afterEach, describe, expect, it, vi } from "vitest";
import { loadDefaultLogoAsset } from "../../src/export-docx";

describe("logo padrao UFLA em ambiente Node/Vitest", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("nao tenta buscar URL relativa em teste Node e resolve sem ruido", async () => {
    const fetchMock = vi.fn();
    const consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    vi.stubGlobal("fetch", fetchMock);

    // Em Node o logo NÃO vem de fetch de URL relativa (que falharia): ou resolve
    // undefined (repositório sem public/assets/ufla-logo.jpeg) ou lê o arquivo
    // local com as dimensões oficiais 7 cm × 2,85 cm (265 × 108 px @96dpi).
    const logo = await loadDefaultLogoAsset();
    if (logo) {
      expect(logo.width).toBe(265);
      expect(logo.height).toBe(108);
      expect(logo.data.byteLength).toBeGreaterThan(0);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
