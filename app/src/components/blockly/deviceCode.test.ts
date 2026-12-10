import "blockly/blocks";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EXAMPLES } from "../../stores/examples";
import { STARTER_PROGRAM } from "../../stores/examples/starter";
import {
  forProgram,
  ifElseProgram,
  repeatProgram,
  sequenceProgram,
  whileProgram,
} from "../school/controlStructures";
import Blockly from "./Blockly";
import { workspaceToDeviceCode } from "./generator";

const num = (n: number) => ({ shadow: { type: "math_number", fields: { NUM: n } } });

/** One program that uses every block in the toolbox. */
const ALL_TOOLBOX_BLOCKS = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: "controls_repeat_ext",
        inputs: {
          TIMES: num(3),
          DO: {
            block: {
              type: "controls_for",
              fields: { VAR: { id: "v_i" } },
              inputs: {
                FROM: num(0),
                TO: num(4),
                BY: num(1),
                DO: {
                  block: {
                    type: "controls_if",
                    inputs: {
                      IF0: {
                        block: {
                          type: "logic_operation",
                          fields: { OP: "AND" },
                          inputs: {
                            A: {
                              block: {
                                type: "math_number_property",
                                fields: { PROPERTY: "EVEN" },
                                inputs: {
                                  NUMBER_TO_CHECK: {
                                    block: {
                                      type: "variables_get",
                                      fields: { VAR: { id: "v_i" } },
                                    },
                                  },
                                },
                              },
                            },
                            B: {
                              block: {
                                type: "logic_compare",
                                fields: { OP: "LT" },
                                inputs: {
                                  A: {
                                    block: {
                                      type: "math_round",
                                      fields: { OP: "ROUND" },
                                      inputs: { NUM: num(2.6) },
                                    },
                                  },
                                  B: { block: { type: "logic_boolean", fields: { BOOL: "TRUE" } } },
                                },
                              },
                            },
                          },
                        },
                      },
                      DO0: {
                        block: {
                          type: "neopixel_set_pixel",
                          inputs: {
                            INDEX: {
                              block: { type: "variables_get", fields: { VAR: { id: "v_i" } } },
                            },
                            R: {
                              block: {
                                type: "math_random_int",
                                inputs: { FROM: num(0), TO: num(255) },
                              },
                            },
                            G: {
                              block: {
                                type: "math_arithmetic",
                                fields: { OP: "MULTIPLY" },
                                inputs: { A: num(2), B: num(3) },
                              },
                            },
                            B: num(0),
                          },
                        },
                      },
                    },
                  },
                },
              },
              next: {
                block: {
                  type: "neopixel_set_all_pixels",
                  inputs: { R: num(1), G: num(2), B: num(3) },
                  next: {
                    block: {
                      type: "neopixel_show",
                      next: {
                        block: {
                          type: "neopixel_delay",
                          inputs: { MS: num(10) },
                          next: { block: { type: "neopixel_clear" } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  },
  variables: [{ name: "i", id: "v_i" }],
};

const PROGRAMS: Record<string, object> = {
  starter: STARTER_PROGRAM,
  allToolboxBlocks: ALL_TOOLBOX_BLOCKS,
  sequence: sequenceProgram().workspace,
  repeat: repeatProgram(3).workspace,
  for: forProgram(0, 9, 2).workspace,
  ifEven: ifElseProgram("even").workspace,
  ifLess: ifElseProgram("lessThan5").workspace,
  while: whileProgram(3).workspace,
  ...Object.fromEntries(EXAMPLES.map((e) => [`example_${e.id}`, e.content])),
};

function deviceCode(state: object, pixelCount = 10): string {
  const ws = new Blockly.Workspace();
  try {
    Blockly.serialization.workspaces.load(state, ws);
    return workspaceToDeviceCode(ws, pixelCount);
  } finally {
    ws.dispose();
  }
}

describe("workspaceToDeviceCode", () => {
  it("emits synchronous calls with the pixel count variables first", () => {
    const code = deviceCode(PROGRAMS.starter, 12);
    expect(
      code.startsWith("var number_of_pixels = 12;\nvar number_of_pixels_minus_one = 11;\n"),
    ).toBe(true);
    expect(code).toContain("setPixelColor(");
    expect(code).not.toContain("await");
  });

  it("leaves the browser generator in async mode afterwards", async () => {
    const { javascriptGenerator } = await import("blockly/javascript");
    deviceCode(PROGRAMS.starter);
    const ws = new Blockly.Workspace();
    Blockly.serialization.workspaces.load(STARTER_PROGRAM, ws);
    expect(javascriptGenerator.workspaceToCode(ws)).toContain("await setPixelColor(");
    ws.dispose();
  });

  for (const [name, state] of Object.entries(PROGRAMS)) {
    it(`${name}: contains no await`, () => {
      expect(deviceCode(state)).not.toMatch(/\bawait\b/);
    });
  }
});

// Runs every program in the firmware's TinyJS interpreter, compiled for the host
// from NeopixelCommander's sources (scripts/tinyjs-check). Skipped when the
// library is not checked out locally.
const LIBRARY_DIR =
  process.env.NEOPIXELCOMMANDER_DIR ??
  join(homedir(), "Documents/Arduino/libraries/NeopixelCommander");
const hasLibrary = existsSync(join(LIBRARY_DIR, "src/TinyJS.cpp"));

type TinyJsResult = { file: string; ok: boolean; limited: boolean; error: string; calls: string[] };

describe.skipIf(!hasLibrary)("device code runs in TinyJS", () => {
  let dir: string;
  let binary: string;

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tinyjs-check-"));
    binary = join(dir, "tinyjs-check");
    execFileSync(resolve(__dirname, "../../../scripts/tinyjs-check/build.sh"), [binary], {
      env: { ...process.env, NEOPIXELCOMMANDER_DIR: LIBRARY_DIR },
    });
  }, 120_000);

  afterAll(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  function runInTinyJs(name: string, code: string): TinyJsResult {
    const file = join(dir, `${name}.js`);
    writeFileSync(file, code);
    let stdout: string;
    try {
      stdout = execFileSync(binary, [file], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    } catch (error) {
      stdout = (error as { stdout: string }).stdout;
    }
    const line = stdout.split("\n").find((l) => l.startsWith("@@RESULT "));
    if (!line) throw new Error(`tinyjs-check printed no result:\n${stdout.slice(0, 2000)}`);
    return JSON.parse(line.slice("@@RESULT ".length));
  }

  for (const [name, state] of Object.entries(PROGRAMS)) {
    it(`${name}: parses and runs`, () => {
      const code = deviceCode(state);
      const result = runInTinyJs(name, code);
      expect(result.error, code).toBe("");
      expect(result.ok).toBe(true);
    });
  }

  it("while: counts up with math_change", () => {
    const result = runInTinyJs("while-calls", deviceCode(PROGRAMS.while));
    expect(result.calls).toEqual([
      "setPixelColor(0,170,0,255)",
      "show()",
      "setPixelColor(1,170,0,255)",
      "show()",
      "setPixelColor(2,170,0,255)",
      "show()",
    ]);
  });

  it("example police: red half and blue half, then swapped", () => {
    const result = runInTinyJs("police-calls", deviceCode(PROGRAMS.example_police, 4));
    expect(result.calls.slice(0, 12)).toEqual([
      "setPixelColor(0,255,0,0)",
      "setPixelColor(1,255,0,0)",
      "setPixelColor(2,0,0,255)",
      "setPixelColor(3,0,0,255)",
      "show()",
      "delay(300)",
      "setPixelColor(0,0,0,255)",
      "setPixelColor(1,0,0,255)",
      "setPixelColor(2,255,0,0)",
      "setPixelColor(3,255,0,0)",
      "show()",
      "delay(300)",
    ]);
  });

  it("changing an unset variable starts from 0 and negative numbers subtract correctly", () => {
    const state = {
      blocks: {
        languageVersion: 0,
        blocks: [
          {
            type: "math_change",
            fields: { VAR: { id: "v_x" } },
            inputs: { DELTA: num(2) },
            next: {
              block: {
                type: "neopixel_set_pixel",
                inputs: {
                  INDEX: {
                    block: {
                      type: "math_arithmetic",
                      fields: { OP: "MINUS" },
                      inputs: {
                        A: { block: { type: "variables_get", fields: { VAR: { id: "v_x" } } } },
                        B: num(-3),
                      },
                    },
                  },
                  R: num(1),
                  G: num(2),
                  B: num(3),
                },
              },
            },
          },
        ],
      },
      variables: [{ name: "x", id: "v_x" }],
    };
    const code = deviceCode(state);
    expect(code).toContain("x - (-3)");
    expect(code).not.toContain("typeof");
    expect(runInTinyJs("change-negative", code).calls).toEqual(["setPixelColor(5,1,2,3)"]);
  });

  it("every math block variant computes like JavaScript", () => {
    const arithmetic = (OP: string, a: number, b: number) => ({
      type: "math_arithmetic",
      fields: { OP },
      inputs: { A: num(a), B: num(b) },
    });
    const round = (OP: string, n: number) => ({
      type: "math_round",
      fields: { OP },
      inputs: { NUM: num(n) },
    });
    const property = (PROPERTY: string, n: number, divisor?: number) => ({
      type: "math_number_property",
      fields: { PROPERTY },
      inputs: {
        NUMBER_TO_CHECK: num(n),
        ...(divisor === undefined ? {} : { DIVISOR: num(divisor) }),
      },
    });
    // [value block, expected result]; booleans arrive as 0/1
    const cases: [object, number][] = [
      [arithmetic("ADD", 7, 2), 9],
      [arithmetic("MINUS", 7, 2), 5],
      [arithmetic("MULTIPLY", 7, 2), 14],
      [arithmetic("DIVIDE", 8, 2), 4],
      [arithmetic("POWER", 7, 2), 49],
      [round("ROUND", 2.5), 3],
      [round("ROUND", 2.4), 2],
      [round("ROUNDUP", 2.1), 3],
      [round("ROUNDDOWN", 2.9), 2],
      [property("EVEN", 7), 0],
      [property("ODD", 7), 1],
      [property("PRIME", 7), 1],
      [property("PRIME", 25), 0],
      [property("WHOLE", 7), 1],
      [property("POSITIVE", 7), 1],
      [property("NEGATIVE", 7), 0],
      [property("DIVISIBLE_BY", 9, 3), 1],
      [
        {
          type: "math_random_int",
          inputs: { FROM: num(4), TO: num(4) },
        },
        4,
      ],
    ];
    // Chain: x = result; set pixel i to (x, 0, 0) for every case, then "set all pixels".
    // Going through a variable lets boolean blocks feed the number input.
    let chain: object = {
      type: "neopixel_set_all_pixels",
      inputs: { R: num(1), G: num(2), B: num(3) },
    };
    for (let i = cases.length - 1; i >= 0; i--) {
      chain = {
        type: "variables_set",
        fields: { VAR: { id: "v_x" } },
        inputs: { VALUE: { block: cases[i][0] } },
        next: {
          block: {
            type: "neopixel_set_pixel",
            inputs: {
              INDEX: num(i),
              R: { block: { type: "variables_get", fields: { VAR: { id: "v_x" } } } },
              G: num(0),
              B: num(0),
            },
            next: { block: chain },
          },
        },
      };
    }
    const code = deviceCode({
      blocks: { languageVersion: 0, blocks: [chain] },
      variables: [{ name: "x", id: "v_x" }],
    });
    const result = runInTinyJs("math-variants", code);
    expect(result.error, code).toBe("");
    expect(result.calls).toEqual([
      ...cases.map(([, expected], i) => `setPixelColor(${i},${expected},0,0)`),
      "setColor(1,2,3)",
    ]);
  });

  it("starter lights every pixel blue and shows", () => {
    const result = runInTinyJs("starter-calls", deviceCode(PROGRAMS.starter, 3));
    expect(result.calls).toEqual(
      expect.arrayContaining([
        "clear()",
        "setPixelColor(0,0,0,255)",
        "setPixelColor(1,0,0,255)",
        "setPixelColor(2,0,0,255)",
        "show()",
      ]),
    );
  });
});
