import { PIXEL_COUNT_VARIABLES } from "../components/blockly/Blockly";

/**
 * Names of the variables a kid created (plus the built-in pixel count variables)
 * in generated JavaScript. Blockly declares all workspace variables together in one
 * `var a, b;` line; loop helpers such as `i_inc` or `i_end` get their own
 * `var i_inc = 1;` with an initializer, so they are left out.
 */
export function getUserVariableNames(code: string): string[] {
  const declaration = code.match(/^var ([\w$]+(?:, [\w$]+)*);$/m);
  const declared = declaration ? declaration[1].split(", ") : [];
  return Array.from(new Set([...declared, ...PIXEL_COUNT_VARIABLES]));
}
