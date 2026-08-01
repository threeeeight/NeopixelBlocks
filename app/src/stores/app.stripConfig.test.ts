import { describe, expect, it } from "vitest";
import { validateStripConfig } from "./app";

describe("validateStripConfig", () => {
  it("accepts the firmware-supported limits and color orders", () => {
    expect(
      validateStripConfig({ pin: 0, pixelCount: 1, colorOrder: "GRB" }),
    ).toBeNull();
    expect(
      validateStripConfig({ pin: 48, pixelCount: 1024, colorOrder: "BGR" }),
    ).toBeNull();
  });

  it("rejects values outside the firmware limits", () => {
    expect(
      validateStripConfig({ pin: 49, pixelCount: 64, colorOrder: "GRB" }),
    ).toMatch(/0 to 48/);
    expect(
      validateStripConfig({ pin: 2, pixelCount: 1025, colorOrder: "GRB" }),
    ).toMatch(/1 to 1024/);
  });
});
