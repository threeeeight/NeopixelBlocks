import { afterEach, describe, expect, it } from "vitest";
import "blockly/blocks";
import { generateArduinoSketch, neoPixelColorOrderFlag, sketchFilename } from "./arduinoGenerator";
import Blockly, { ensurePixelCountVariables } from "./Blockly";

const workspaces: Blockly.Workspace[] = [];

function createWorkspace() {
  const workspace = new Blockly.Workspace();
  ensurePixelCountVariables(workspace);
  workspaces.push(workspace);
  return workspace;
}

function connectNumber(block: Blockly.Block, input: string, value: number) {
  const number = block.workspace.newBlock("math_number");
  number.setFieldValue(String(value), "NUM");
  block.getInput(input)!.connection!.connect(number.outputConnection!);
  return number;
}

function connectVariable(block: Blockly.Block, input: string, variableId: string) {
  const getter = block.workspace.newBlock("variables_get");
  getter.setFieldValue(variableId, "VAR");
  block.getInput(input)!.connection!.connect(getter.outputConnection!);
  return getter;
}

afterEach(() => {
  while (workspaces.length) {
    workspaces.pop()?.dispose();
  }
});

describe("Arduino export helpers", () => {
  it("maps color orders to Adafruit NeoPixel flags", () => {
    expect(neoPixelColorOrderFlag("GRB")).toBe("NEO_GRB");
    expect(neoPixelColorOrderFlag("RGB")).toBe("NEO_RGB");
    expect(neoPixelColorOrderFlag("BGR")).toBe("NEO_BGR");
  });

  it("builds a safe .ino filename", () => {
    expect(sketchFilename("Chase")).toBe("Chase.ino");
    expect(sketchFilename("my program!")).toBe("my_program.ino");
    expect(sketchFilename("")).toBe("program.ino");
  });
});

describe("generateArduinoSketch", () => {
  it("wraps an empty workspace in a complete Adafruit sketch", () => {
    const sketch = generateArduinoSketch(createWorkspace(), {
      pin: 5,
      pixelCount: 12,
      colorOrder: "RGB",
    });

    expect(sketch).toContain("#include <Adafruit_NeoPixel.h>");
    expect(sketch).toContain("#define PIN 5");
    expect(sketch).toContain("#define NUM_PIXELS 12");
    expect(sketch).toContain("NEO_RGB + NEO_KHZ800");
    expect(sketch).toContain("const long number_of_pixels = NUM_PIXELS;");
    expect(sketch).toContain("const long number_of_pixels_minus_one = NUM_PIXELS - 1;");
    expect(sketch).toContain("void setup() {");
    expect(sketch).toContain("strip.begin();");
    expect(sketch).toMatch(/void loop\(\) \{\n\}\n$/);
  });

  it("generates NeoPixel statements", () => {
    const workspace = createWorkspace();
    const setAll = workspace.newBlock("neopixel_set_all_pixels");
    connectNumber(setAll, "R", 255);
    connectNumber(setAll, "G", 0);
    connectNumber(setAll, "B", 32);
    const setPixel = workspace.newBlock("neopixel_set_pixel");
    connectNumber(setPixel, "INDEX", 3);
    connectNumber(setPixel, "R", 1);
    connectNumber(setPixel, "G", 2);
    connectNumber(setPixel, "B", 3);
    setAll.nextConnection!.connect(setPixel.previousConnection!);
    setPixel.nextConnection!.connect(workspace.newBlock("neopixel_show").previousConnection!);

    const sketch = generateArduinoSketch(workspace);

    expect(sketch).toContain("strip.fill(strip.Color(255, 0, 32));");
    expect(sketch).toContain("strip.setPixelColor(3, strip.Color(1, 2, 3));");
    expect(sketch).toContain("strip.show();");
    expect(sketch.indexOf("strip.fill")).toBeGreaterThan(sketch.indexOf("void setup()"));
    expect(sketch.indexOf("strip.fill")).toBeLessThan(sketch.indexOf("void loop()"));
  });

  it("generates clear, delay, loops, and arithmetic", () => {
    const workspace = createWorkspace();
    const clear = workspace.newBlock("neopixel_clear");
    const loop = workspace.newBlock("controls_for");
    const index = workspace.createVariable("i");
    loop.setFieldValue(index.getId(), "VAR");
    connectNumber(loop, "FROM", 0);
    connectNumber(loop, "TO", 7);
    connectNumber(loop, "BY", 1);
    const delay = workspace.newBlock("neopixel_delay");
    connectNumber(delay, "MS", 50);
    loop.getInput("DO")!.connection!.connect(delay.previousConnection!);
    clear.nextConnection!.connect(loop.previousConnection!);

    const sketch = generateArduinoSketch(workspace, {
      pin: 2,
      pixelCount: 8,
      colorOrder: "GRB",
    });

    expect(sketch).toContain("strip.clear();");
    expect(sketch).toContain("for (i = 0; i <= 7; i++) {");
    expect(sketch).toContain("delay(50);");
    expect(sketch).toContain("long i = 0;");
  });

  it("uses built-in pixel variables and ignores assignments to them", () => {
    const workspace = createWorkspace();
    const pixelCount = workspace.getVariable("number_of_pixels")!;
    const assignment = workspace.newBlock("variables_set");
    assignment.setFieldValue(pixelCount.getId(), "VAR");
    connectNumber(assignment, "VALUE", 99);
    const setPixel = workspace.newBlock("neopixel_set_pixel");
    connectVariable(
      setPixel,
      "INDEX",
      workspace.getVariable("number_of_pixels_minus_one")!.getId(),
    );
    connectNumber(setPixel, "R", 255);
    connectNumber(setPixel, "G", 0);
    connectNumber(setPixel, "B", 0);
    assignment.nextConnection!.connect(setPixel.previousConnection!);

    const sketch = generateArduinoSketch(workspace);

    expect(sketch).toContain("// Built-in pixel variables are read-only.");
    expect(sketch).toContain(
      "strip.setPixelColor(number_of_pixels_minus_one, strip.Color(255, 0, 0));",
    );
    expect(sketch).not.toContain("number_of_pixels = 99");
  });

  it("generates if, compare, and random helpers", () => {
    const workspace = createWorkspace();
    const iff = workspace.newBlock("controls_if");
    const compare = workspace.newBlock("logic_compare");
    compare.setFieldValue("EQ", "OP");
    connectNumber(compare, "A", 1);
    connectNumber(compare, "B", 1);
    iff.getInput("IF0")!.connection!.connect(compare.outputConnection!);
    const setAll = workspace.newBlock("neopixel_set_all_pixels");
    const random = workspace.newBlock("math_random_int");
    connectNumber(random, "FROM", 0);
    connectNumber(random, "TO", 255);
    setAll.getInput("R")!.connection!.connect(random.outputConnection!);
    connectNumber(setAll, "G", 0);
    connectNumber(setAll, "B", 0);
    iff.getInput("DO0")!.connection!.connect(setAll.previousConnection!);

    const sketch = generateArduinoSketch(workspace);

    expect(sketch).toContain("if (1 == 1) {");
    expect(sketch).toContain("strip.fill(strip.Color(mathRandomInt(0, 255), 0, 0));");
    expect(sketch).toContain("long mathRandomInt(long a, long b) {");
    expect(sketch).toContain("return random(a, b + 1);");
  });

  it("generates number property checks", () => {
    const workspace = createWorkspace();
    const variable = workspace.createVariable("i");
    const checks = ["EVEN", "ODD", "POSITIVE", "PRIME", "DIVISIBLE_BY"].map((property) => {
      const iff = workspace.newBlock("controls_if");
      const check = workspace.newBlock("math_number_property");
      check.setFieldValue(property, "PROPERTY");
      connectVariable(check, "NUMBER_TO_CHECK", variable.getId());
      if (property === "DIVISIBLE_BY") {
        connectNumber(check, "DIVISOR", 3);
      }
      iff.getInput("IF0")!.connection!.connect(check.outputConnection!);
      return iff;
    });
    expect(checks).toHaveLength(5);

    const sketch = generateArduinoSketch(workspace);

    expect(sketch).toContain("if (((long) (i)) % 2 == 0) {");
    expect(sketch).toContain("if (((long) (i)) % 2 != 0) {");
    expect(sketch).toContain("if (i > 0) {");
    expect(sketch).toContain("if (mathIsPrime(i)) {");
    expect(sketch).toContain("bool mathIsPrime(long n) {");
    expect(sketch).toContain("if (mathIsDivisibleBy(i, 3)) {");
    expect(sketch).toContain("return divisor != 0 && n % divisor == 0;");
  });
});
