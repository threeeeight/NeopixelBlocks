// Pure step generators for the control structure demos in the School "Programming" tab.
// Each generator returns a Blockly workspace state (the same blocks used in the editor)
// and the list of frames (one per executed step) that the demo player steps through.
// Frames reference the executing block by id so the player can highlight it.

export type Rgb = { r: number; g: number; b: number };

export interface Frame {
  /** Id of the block currently executing, null before the program starts. */
  blockId: string | null;
  /** What the strip actually shows (changes only on a `show` block). */
  leds: Rgb[];
  /** Colors set with `set pixel` but not necessarily shown yet. */
  buffer: Rgb[];
  vars: Record<string, number>;
  /** Result of the condition evaluated in this step, if any. */
  condition?: boolean;
}

/** Blockly JSON serialization block (subset we use). */
export interface BlockState {
  type: string;
  id?: string;
  x?: number;
  y?: number;
  fields?: Record<string, unknown>;
  inputs?: Record<string, { block?: BlockState; shadow?: BlockState }>;
  next?: { block: BlockState };
  extraState?: unknown;
}

/** Blockly JSON workspace state, loadable with Blockly.serialization.workspaces.load. */
export interface WorkspaceState {
  blocks: { languageVersion: 0; blocks: BlockState[] };
  variables?: { name: string; id: string }[];
}

export interface Program {
  workspace: WorkspaceState;
  frames: Frame[];
}

export const LED_COUNT = 10;

export const OFF: Rgb = { r: 0, g: 0, b: 0 };
export const RED: Rgb = { r: 255, g: 0, b: 0 };
export const GREEN: Rgb = { r: 0, g: 200, b: 0 };
export const BLUE: Rgb = { r: 0, g: 80, b: 255 };
export const ORANGE: Rgb = { r: 255, g: 140, b: 0 };
export const PURPLE: Rgb = { r: 170, g: 0, b: 255 };

// ---------- Blockly JSON helpers ----------

const num = (n: number) => ({ shadow: { type: "math_number", fields: { NUM: n } } });

const varField = (id: string) => ({ VAR: { id } });

const getVar = (id: string) => ({ block: { type: "variables_get", fields: varField(id) } });

/** Chains statement blocks via `next`, returning the first one. */
const chain = (...blocks: BlockState[]): BlockState => {
  for (let i = blocks.length - 2; i >= 0; i--) {
    blocks[i] = { ...blocks[i], next: { block: blocks[i + 1] } };
  }
  return blocks[0];
};

const setPixel = (
  id: string,
  index: { block?: BlockState; shadow?: BlockState },
  { r, g, b }: Rgb,
): BlockState => ({
  type: "neopixel_set_pixel",
  id,
  inputs: { INDEX: index, R: num(r), G: num(g), B: num(b) },
});

const setVar = (id: string, varId: string, value: number): BlockState => ({
  type: "variables_set",
  id,
  fields: varField(varId),
  inputs: { VALUE: { block: { type: "math_number", fields: { NUM: value } } } },
});

const changeVar = (id: string, varId: string, by: number): BlockState => ({
  type: "math_change",
  id,
  fields: varField(varId),
  inputs: { DELTA: num(by) },
});

const show = (id: string): BlockState => ({ type: "neopixel_show", id });

const workspaceOf = (
  top: BlockState,
  variables: { name: string; id: string }[] = [],
): WorkspaceState => ({
  blocks: { languageVersion: 0, blocks: [{ ...top, x: 10, y: 10 }] },
  variables,
});

const VAR_I = { name: "i", id: "var_i" };
const VAR_COUNT = { name: "count", id: "var_count" };

// ---------- Frame recording ----------

const emptyStrip = (): Rgb[] => Array.from({ length: LED_COUNT }, () => OFF);

/** Mirrors the real strip: `set pixel` writes a buffer, `show` makes it visible. */
class Recorder {
  buffer = emptyStrip();
  leds = emptyStrip();
  frames: Frame[] = [{ blockId: null, leds: emptyStrip(), buffer: emptyStrip(), vars: {} }];

  setPixel(index: number, color: Rgb) {
    if (index < 0 || index >= LED_COUNT) return;
    this.buffer = this.buffer.map((led, i) => (i === index ? color : led));
  }

  show() {
    this.leds = this.buffer;
  }

  record(blockId: string, vars: Record<string, number>, condition?: boolean) {
    this.frames.push({
      blockId,
      leds: this.leds,
      buffer: this.buffer,
      vars: { ...vars },
      condition,
    });
  }
}

// ---------- Programs ----------

export function sequenceProgram(): Program {
  const colors = [RED, GREEN, BLUE];
  const ids = ["seq_0", "seq_1", "seq_2"];
  const workspace = workspaceOf(
    chain(...colors.map((c, i) => setPixel(ids[i], num(i), c)), show("seq_show")),
  );
  const rec = new Recorder();
  colors.forEach((color, i) => {
    rec.setPixel(i, color);
    rec.record(ids[i], {});
  });
  rec.show();
  rec.record("seq_show", {});
  return { workspace, frames: rec.frames };
}

export function repeatProgram(times: number): Program {
  const workspace = workspaceOf(
    chain(setVar("rep_init", VAR_COUNT.id, 0), {
      type: "controls_repeat_ext",
      id: "rep_loop",
      inputs: {
        TIMES: num(times),
        DO: {
          block: chain(
            setPixel("rep_pixel", getVar(VAR_COUNT.id), GREEN),
            show("rep_show"),
            changeVar("rep_change", VAR_COUNT.id, 1),
          ),
        },
      },
    }),
    [VAR_COUNT],
  );
  const rec = new Recorder();
  let count = 0;
  rec.record("rep_init", { count });
  for (let round = 1; round <= times; round++) {
    rec.record("rep_loop", { count, round });
    rec.setPixel(count, GREEN);
    rec.record("rep_pixel", { count, round });
    rec.show();
    rec.record("rep_show", { count, round });
    count += 1;
    rec.record("rep_change", { count, round });
  }
  return { workspace, frames: rec.frames };
}

/** Mirrors Blockly's controls_for: counts down when from > to, step is always |by|. */
function countWith(from: number, to: number, by: number): number[] {
  const step = Math.abs(by) || 1;
  const values: number[] = [];
  if (from <= to) {
    for (let i = from; i <= to; i += step) values.push(i);
  } else {
    for (let i = from; i >= to; i -= step) values.push(i);
  }
  return values;
}

const forBlock = (
  id: string,
  from: number,
  to: number,
  by: number,
  body: BlockState,
): BlockState => ({
  type: "controls_for",
  id,
  fields: varField(VAR_I.id),
  inputs: { FROM: num(from), TO: num(to), BY: num(by), DO: { block: body } },
});

export function forProgram(from: number, to: number, by: number): Program {
  const workspace = workspaceOf(
    forBlock(
      "for_loop",
      from,
      to,
      by,
      chain(setPixel("for_pixel", getVar(VAR_I.id), RED), show("for_show")),
    ),
    [VAR_I],
  );
  const rec = new Recorder();
  for (const i of countWith(from, to, by)) {
    rec.record("for_loop", { i });
    rec.setPixel(i, RED);
    rec.record("for_pixel", { i });
    rec.show();
    rec.record("for_show", { i });
  }
  return { workspace, frames: rec.frames };
}

export type IfCondition = "even" | "lessThan5" | "equals3";

const compare = (op: "LT" | "EQ", value: number): BlockState => ({
  type: "logic_compare",
  fields: { OP: op },
  inputs: { A: getVar(VAR_I.id), B: { block: { type: "math_number", fields: { NUM: value } } } },
});

export const IF_CONDITIONS: Record<
  IfCondition,
  { block: () => BlockState; test: (i: number) => boolean }
> = {
  even: {
    block: () => ({
      type: "math_number_property",
      fields: { PROPERTY: "EVEN" },
      inputs: { NUMBER_TO_CHECK: getVar(VAR_I.id) },
    }),
    test: (i) => i % 2 === 0,
  },
  lessThan5: { block: () => compare("LT", 5), test: (i) => i < 5 },
  equals3: { block: () => compare("EQ", 3), test: (i) => i === 3 },
};

export function ifElseProgram(condition: IfCondition): Program {
  const { block, test } = IF_CONDITIONS[condition];
  const workspace = workspaceOf(
    forBlock(
      "if_loop",
      0,
      LED_COUNT - 1,
      1,
      chain(
        {
          type: "controls_if",
          id: "if_check",
          extraState: { hasElse: true },
          inputs: {
            IF0: { block: block() },
            DO0: { block: setPixel("if_then", getVar(VAR_I.id), BLUE) },
            ELSE: { block: setPixel("if_else", getVar(VAR_I.id), ORANGE) },
          },
        },
        show("if_show"),
      ),
    ),
    [VAR_I],
  );
  const rec = new Recorder();
  for (let i = 0; i < LED_COUNT; i++) {
    rec.record("if_loop", { i });
    const result = test(i);
    rec.record("if_check", { i }, result);
    rec.setPixel(i, result ? BLUE : ORANGE);
    rec.record(result ? "if_then" : "if_else", { i });
    rec.show();
    rec.record("if_show", { i });
  }
  return { workspace, frames: rec.frames };
}

export function whileProgram(limit: number): Program {
  const workspace = workspaceOf(
    chain(setVar("while_init", VAR_I.id, 0), {
      type: "controls_whileUntil",
      id: "while_loop",
      fields: { MODE: "WHILE" },
      inputs: {
        BOOL: { block: compare("LT", limit) },
        DO: {
          block: chain(
            setPixel("while_pixel", getVar(VAR_I.id), PURPLE),
            show("while_show"),
            changeVar("while_change", VAR_I.id, 1),
          ),
        },
      },
    }),
    [VAR_I],
  );
  const rec = new Recorder();
  let i = 0;
  rec.record("while_init", { i });
  // The condition is checked once more after the last round; that false check ends the loop.
  for (;;) {
    const result = i < limit;
    rec.record("while_loop", { i }, result);
    if (!result) break;
    rec.setPixel(i, PURPLE);
    rec.record("while_pixel", { i });
    rec.show();
    rec.record("while_show", { i });
    i += 1;
    rec.record("while_change", { i });
  }
  return { workspace, frames: rec.frames };
}

/** All block ids in a workspace state (used by tests to check frames point at real blocks). */
export function collectBlockIds(state: WorkspaceState): string[] {
  const ids: string[] = [];
  const visit = (block?: BlockState) => {
    if (!block) return;
    if (block.id) ids.push(block.id);
    for (const input of Object.values(block.inputs ?? {})) {
      visit(input.block);
      visit(input.shadow);
    }
    visit(block.next?.block);
  };
  state.blocks.blocks.forEach(visit);
  return ids;
}
