import { javascriptGenerator, Order } from "blockly/javascript";
import type Blockly from "./Blockly";
import { PIXEL_COUNT_VARIABLES } from "./Blockly";

// Track generation mode
let isUploadMode = false;

export function setUploadMode(enabled: boolean) {
  isUploadMode = enabled;
}

export function prependPixelCountVariables(code: string, pixelCount: number) {
  const count = Number.isInteger(pixelCount) && pixelCount > 0 ? pixelCount : 64;
  const [pixelCountName, lastPixelIndexName] = PIXEL_COUNT_VARIABLES;
  return `var ${pixelCountName} = ${count};\nvar ${lastPixelIndexName} = ${count - 1};\n${code}`;
}

/**
 * Generates code for the firmware's TinyJS interpreter: plain synchronous calls
 * (no `await`), with the built-in pixel count variables prepended.
 */
export function workspaceToDeviceCode(workspace: Blockly.Workspace, pixelCount: number): string {
  setUploadMode(true);
  try {
    return prependPixelCountVariables(javascriptGenerator.workspaceToCode(workspace), pixelCount);
  } finally {
    setUploadMode(false);
  }
}

function isBuiltInPixelVariable(block: Blockly.Block) {
  const variable = block.workspace.getVariableById(block.getFieldValue("VAR"));
  return variable
    ? PIXEL_COUNT_VARIABLES.includes(variable.getName() as (typeof PIXEL_COUNT_VARIABLES)[number])
    : false;
}

const standardVariableSetGenerator = (javascriptGenerator as any).forBlock["variables_set"];
const standardVariableChangeGenerator = (javascriptGenerator as any).forBlock["math_change"];

(javascriptGenerator as any).forBlock["variables_set"] = (
  block: Blockly.Block,
  generator: typeof javascriptGenerator,
) => {
  if (isBuiltInPixelVariable(block)) {
    return "// Built-in pixel variables are read-only.\n";
  }
  return standardVariableSetGenerator(block, generator);
};

(javascriptGenerator as any).forBlock["math_change"] = (
  block: Blockly.Block,
  generator: typeof javascriptGenerator,
) => {
  if (isBuiltInPixelVariable(block)) {
    return "// Built-in pixel variables are read-only.\n";
  }
  if (isUploadMode) {
    // TinyJS has no `typeof`; the standard generator emits
    // `x = (typeof x === 'number' ? x : 0) + delta;`.
    const name = generator.getVariableName(block.getFieldValue("VAR"));
    const delta = generator.valueToCode(block, "DELTA", Order.ADDITION) || "0";
    return `${name} = (${name} == undefined ? 0 : ${name}) + ${delta};\n`;
  }
  return standardVariableChangeGenerator(block, generator);
};

const standardNumberGenerator = (javascriptGenerator as any).forBlock["math_number"];

(javascriptGenerator as any).forBlock["math_number"] = (
  block: Blockly.Block,
  generator: typeof javascriptGenerator,
) => {
  const [code, order] = standardNumberGenerator(block, generator);
  // TinyJS only parses unary minus at the start of an expression, so
  // `a - -1` fails while `a - (-1)` works.
  if (isUploadMode && code.startsWith("-")) {
    return [`(${code})`, Order.ATOMIC];
  }
  return [code, order];
};

// Define code generators
(javascriptGenerator as any).forBlock["neopixel_program"] = (block: Blockly.Block) => {
  const setupBlocks = block.getInputTargetBlock("SETUP");
  const loopBlocks = block.getInputTargetBlock("LOOP");
  const getNum = (block: Blockly.Block, name: string): number => {
    const code = javascriptGenerator.valueToCode(block, name, Order.ATOMIC);
    if (!code) return 0;
    const value = Number(code);
    return Number.isFinite(value) ? value : 0;
  };
  const generateCmds = (block: Blockly.Block | null) => {
    const cmds: any[] = [];
    while (block) {
      switch (block.type) {
        case "neopixel_set_pixel":
          cmds.push({
            cmd: "setPixelColor",
            index: getNum(block, "INDEX"),
            r: getNum(block, "R"),
            g: getNum(block, "G"),
            b: getNum(block, "B"),
          });
          break;
        case "neopixel_set_all_pixels":
          cmds.push({
            cmd: "setColor",
            r: getNum(block, "R"),
            g: getNum(block, "G"),
            b: getNum(block, "B"),
          });
          break;
        case "neopixel_show":
          cmds.push({ cmd: "show" });
          break;
        case "neopixel_clear":
          cmds.push({ cmd: "clear" });
          break;
        case "neopixel_delay":
          cmds.push({ cmd: "delay", ms: getNum(block, "MS") });
          break;
        default:
          console.warn("Unhandled block type:", block.type);
      }
      block = block.getNextBlock();
    }
    return cmds;
  };
  const setupCmds = generateCmds(setupBlocks);
  const loopCmds = generateCmds(loopBlocks);
  console.log("SETUP:", setupCmds);
  console.log("LOOP:", loopCmds);
  return [JSON.stringify({ setup: setupCmds, loop: loopCmds }), Order.ATOMIC];
};

(javascriptGenerator as any).forBlock["neopixel_set_pixel"] = (block: Blockly.Block) => {
  const index = javascriptGenerator.valueToCode(block, "INDEX", Order.ATOMIC) || "0";
  const r = javascriptGenerator.valueToCode(block, "R", Order.ATOMIC) || "0";
  const g = javascriptGenerator.valueToCode(block, "G", Order.ATOMIC) || "0";
  const b = javascriptGenerator.valueToCode(block, "B", Order.ATOMIC) || "0";

  if (isUploadMode) {
    return `setPixelColor(${index}, ${r}, ${g}, ${b});\n`;
  }
  return `await setPixelColor(${index}, ${r}, ${g}, ${b});\n`;
};

(javascriptGenerator as any).forBlock["neopixel_set_all_pixels"] = (block: Blockly.Block) => {
  const r = javascriptGenerator.valueToCode(block, "R", Order.ATOMIC) || "0";
  const g = javascriptGenerator.valueToCode(block, "G", Order.ATOMIC) || "0";
  const b = javascriptGenerator.valueToCode(block, "B", Order.ATOMIC) || "0";

  if (isUploadMode) {
    return `setColor(${r}, ${g}, ${b});\n`;
  }
  return `await setColor(${r}, ${g}, ${b});\n`;
};

(javascriptGenerator as any).forBlock["neopixel_show"] = () => {
  if (isUploadMode) {
    return `show();\n`;
  }
  return `await show();\n`;
};

(javascriptGenerator as any).forBlock["neopixel_clear"] = () => {
  if (isUploadMode) {
    return `clear();\n`;
  }
  return `await clear();\n`;
};

(javascriptGenerator as any).forBlock["neopixel_delay"] = (block: Blockly.Block) => {
  const ms = javascriptGenerator.valueToCode(block, "MS", Order.ATOMIC) || "0";

  if (isUploadMode) {
    return `delay(${ms});\n`;
  }
  return `await delay(${ms});\n`;
};
