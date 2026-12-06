import { describe, expect, it } from "vitest";
import { detectBrowserLanguage } from "./i18n";

describe("detectBrowserLanguage", () => {
  it("uses the first supported browser language", () => {
    expect(detectBrowserLanguage(["fr-FR", "es-MX", "en"])).toBe("es");
    expect(detectBrowserLanguage(["de-AT"])).toBe("de");
    expect(detectBrowserLanguage(["zh-CN"])).toBe("zh");
  });

  it("falls back to English", () => {
    expect(detectBrowserLanguage(["fr-FR", "it"])).toBe("en");
    expect(detectBrowserLanguage([])).toBe("en");
  });
});
