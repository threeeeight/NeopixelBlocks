import * as Blockly from "blockly";
import i18n from "../../i18n";

export const PIXEL_COUNT_VARIABLES = ["number_of_pixels", "number_of_pixels_minus_one"] as const;

export function ensurePixelCountVariables(workspace: Blockly.Workspace) {
  PIXEL_COUNT_VARIABLES.forEach((name) => {
    if (!workspace.getVariable(name)) {
      workspace.createVariable(name);
    }
  });
}

// Define Blockly blocks
Blockly.Blocks["neopixel_program"] = {
  init: function () {
    this.appendDummyInput().appendField("Program");
    this.appendStatementInput("SETUP").setCheck(null).appendField("Setup");
    this.appendStatementInput("LOOP").setCheck(null).appendField("Loop");
    this.setColour(160);
    this.setTooltip(() => i18n.t("block_tooltip_program"));
    this.setHelpUrl("");
  },
};

Blockly.Blocks["neopixel_set_pixel"] = {
  init: function () {
    this.appendDummyInput().appendField("set pixel");
    this.appendValueInput("INDEX").setCheck("Number").appendField("index");
    this.appendValueInput("R").setCheck("Number").appendField("R");
    this.appendValueInput("G").setCheck("Number").appendField("G");
    this.appendValueInput("B").setCheck("Number").appendField("B");
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(290);
    this.setTooltip(() => i18n.t("block_tooltip_set_pixel"));
  },
};

Blockly.Blocks["neopixel_set_all_pixels"] = {
  init: function () {
    this.appendDummyInput().appendField("set all pixels");
    this.appendValueInput("R").setCheck("Number").appendField("R");
    this.appendValueInput("G").setCheck("Number").appendField("G");
    this.appendValueInput("B").setCheck("Number").appendField("B");
    this.setInputsInline(true);
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(290);
    this.setTooltip(() => i18n.t("block_tooltip_set_all_pixels"));
  },
};

Blockly.Blocks["neopixel_show"] = {
  init: function () {
    this.appendDummyInput().appendField("show");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(290);
    this.setTooltip(() => i18n.t("block_tooltip_show"));
  },
};

Blockly.Blocks["neopixel_clear"] = {
  init: function () {
    this.appendDummyInput().appendField("clear");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(290);
    this.setTooltip(() => i18n.t("block_tooltip_clear"));
  },
};

Blockly.Blocks["neopixel_delay"] = {
  init: function () {
    this.appendValueInput("MS").setCheck("Number").appendField("delay");
    this.appendDummyInput().appendField("ms");
    this.setPreviousStatement(true, null);
    this.setNextStatement(true, null);
    this.setColour(290);
    this.setTooltip(() => i18n.t("block_tooltip_delay"));
  },
};

export default Blockly;
