// Small builders for writing example programs as Blockly workspace JSON.
// They produce the same serialized format the editor saves.

type Block = { type: string; [key: string]: unknown };
type Value = number | Block;

/** Variable ids of the built-in pixel count variables (matched by name in the editor). */
export const PIXEL_COUNT = { name: "number_of_pixels", id: "ex_pixel_count" };
export const LAST_PIXEL = { name: "number_of_pixels_minus_one", id: "ex_last_pixel" };

const input = (value: Value) =>
  typeof value === "number"
    ? { shadow: { type: "math_number", fields: { NUM: value } } }
    : { block: value };

/** Appends `tail` after the last statement of `chain` (which may already have a next). */
function append(chain: Block, tail: Block): Block {
  const next = (chain.next as { block: Block } | undefined)?.block;
  return { ...chain, next: { block: next ? append(next, tail) : tail } };
}

/** Links statements (or chains of statements) so each runs after the previous one. */
export function seq(...blocks: Block[]): Block {
  const [first, ...rest] = blocks;
  if (rest.length === 0) return { ...first };
  return append(first, seq(...rest));
}

export const variable = (id: string): Block => ({ type: "variables_get", fields: { VAR: { id } } });
export const pixelCount = () => variable(PIXEL_COUNT.id);
export const lastPixel = () => variable(LAST_PIXEL.id);

export const clear = (): Block => ({ type: "neopixel_clear" });
export const show = (): Block => ({ type: "neopixel_show" });
export const delay = (ms: Value): Block => ({ type: "neopixel_delay", inputs: { MS: input(ms) } });

export const setPixel = (index: Value, r: Value, g: Value, b: Value): Block => ({
  type: "neopixel_set_pixel",
  inputs: { INDEX: input(index), R: input(r), G: input(g), B: input(b) },
});

export const setAll = (r: Value, g: Value, b: Value): Block => ({
  type: "neopixel_set_all_pixels",
  inputs: { R: input(r), G: input(g), B: input(b) },
});

export const forever = (...body: Block[]): Block => ({
  type: "controls_whileUntil",
  fields: { MODE: "WHILE" },
  inputs: {
    BOOL: { block: { type: "logic_boolean", fields: { BOOL: "TRUE" } } },
    DO: { block: seq(...body) },
  },
});

export const repeat = (times: Value, ...body: Block[]): Block => ({
  type: "controls_repeat_ext",
  inputs: { TIMES: input(times), DO: { block: seq(...body) } },
});

export const count = (
  varId: string,
  from: Value,
  to: Value,
  by: Value,
  ...body: Block[]
): Block => ({
  type: "controls_for",
  fields: { VAR: { id: varId } },
  inputs: { FROM: input(from), TO: input(to), BY: input(by), DO: { block: seq(...body) } },
});

type Op = "ADD" | "MINUS" | "MULTIPLY" | "DIVIDE";
export const math = (op: Op, a: Value, b: Value): Block => ({
  type: "math_arithmetic",
  fields: { OP: op },
  inputs: { A: input(a), B: input(b) },
});

export const roundDown = (value: Value): Block => ({
  type: "math_round",
  fields: { OP: "ROUNDDOWN" },
  inputs: { NUM: input(value) },
});

export const random = (from: Value, to: Value): Block => ({
  type: "math_random_int",
  inputs: { FROM: input(from), TO: input(to) },
});

export const setVariable = (id: string, value: Value): Block => ({
  type: "variables_set",
  fields: { VAR: { id } },
  inputs: { VALUE: input(value) },
});

export const compare = (
  op: "EQ" | "NEQ" | "LT" | "LTE" | "GT" | "GTE",
  a: Value,
  b: Value,
): Block => ({
  type: "logic_compare",
  fields: { OP: op },
  inputs: { A: input(a), B: input(b) },
});

/** if condition then … else … */
export const ifElse = (condition: Block, then: Block, otherwise: Block): Block => ({
  type: "controls_if",
  extraState: { hasElse: true },
  inputs: { IF0: { block: condition }, DO0: { block: then }, ELSE: { block: otherwise } },
});

/** A complete workspace: one top-level script plus the variables it uses. */
export function program(script: Block, variables: { name: string; id: string }[] = []) {
  return {
    blocks: { languageVersion: 0, blocks: [{ ...script, x: 40, y: 40 }] },
    variables: [...variables, PIXEL_COUNT, LAST_PIXEL],
  };
}
