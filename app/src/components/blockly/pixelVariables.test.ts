import { describe, expect, it } from "vitest";
import "blockly/blocks";
import Blockly, { ensurePixelCountVariables } from "./Blockly";
import { javascriptGenerator } from "blockly/javascript";
import { prependPixelCountVariables } from "./generator";

describe("built-in pixel variables", () => {
  it("adds the pixel values to Blockly's Variables category", () => {
    const workspace = new Blockly.Workspace();

    ensurePixelCountVariables(workspace);

    expect(workspace.getVariable("number_of_pixels")).toBeDefined();
    expect(
      workspace.getVariable("number_of_pixels_minus_one"),
    ).toBeDefined();
  });

  it("initializes the variables for the selected target", () => {
    expect(prependPixelCountVariables("setPixelColor(0, 1, 2, 3);", 144)).toBe(
      "var number_of_pixels = 144;\nvar number_of_pixels_minus_one = 143;\nsetPixelColor(0, 1, 2, 3);",
    );
  });

  it("does not generate assignments to built-in pixel variables", () => {
    const workspace = new Blockly.Workspace();
    ensurePixelCountVariables(workspace);
    const variable = workspace.getVariable("number_of_pixels");
    const assignment = workspace.newBlock("variables_set");
    assignment.setFieldValue(variable!.getId(), "VAR");

    expect(javascriptGenerator.workspaceToCode(workspace)).toContain(
      "// Built-in pixel variables are read-only.",
    );
  });
});
