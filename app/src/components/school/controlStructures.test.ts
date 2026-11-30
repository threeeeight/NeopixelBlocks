import { describe, expect, it } from "vitest";
import {
  BLUE,
  collectBlockIds,
  forProgram,
  GREEN,
  ifElseProgram,
  LED_COUNT,
  OFF,
  ORANGE,
  PURPLE,
  RED,
  repeatProgram,
  sequenceProgram,
  whileProgram,
} from "./controlStructures";

const last = <T>(arr: T[]) => arr[arr.length - 1];
const litIndices = (leds: { r: number; g: number; b: number }[]) =>
  leds.flatMap((led, i) => (led === OFF ? [] : [i]));

describe("control structure demos", () => {
  it("starts every program with all LEDs off and no active line", () => {
    for (const program of [
      sequenceProgram(),
      repeatProgram(3),
      forProgram(0, 9, 1),
      whileProgram(2),
    ]) {
      expect(program.frames[0].blockId).toBeNull();
      expect(program.frames[0].leds).toHaveLength(LED_COUNT);
      expect(litIndices(program.frames[0].leds)).toEqual([]);
    }
  });

  it("sequence runs each line once, top to bottom", () => {
    const { frames } = sequenceProgram();
    expect(frames.slice(1).map((f) => f.blockId)).toEqual(["seq_0", "seq_1", "seq_2", "seq_show"]);
    expect(last(frames).leds.slice(0, 3)).toEqual([RED, GREEN, BLUE]);
  });

  it("set pixel only fills the buffer; LEDs light up on show", () => {
    const { frames } = sequenceProgram();
    const beforeShow = frames[frames.length - 2];
    expect(litIndices(beforeShow.leds)).toEqual([]);
    expect(beforeShow.buffer.slice(0, 3)).toEqual([RED, GREEN, BLUE]);

    const loop = forProgram(0, 9, 1).frames;
    const pixelStep = loop.find((f) => f.blockId === "for_pixel" && f.vars.i === 2);
    const showStep = loop.find((f) => f.blockId === "for_show" && f.vars.i === 2);
    expect(pixelStep?.leds[2]).toEqual(OFF);
    expect(showStep?.leds[2]).toEqual(RED);
  });

  it("repeat lights exactly n LEDs", () => {
    const { frames } = repeatProgram(4);
    expect(litIndices(last(frames).leds)).toEqual([0, 1, 2, 3]);
    expect(last(frames).leds[0]).toEqual(GREEN);
    expect(last(frames).vars.count).toBe(4);
  });

  it("count with skips LEDs when by is 2", () => {
    const { frames } = forProgram(0, 9, 2);
    expect(litIndices(last(frames).leds)).toEqual([0, 2, 4, 6, 8]);
    expect(last(frames).leds[0]).toEqual(RED);
  });

  it("count with counts down when from > to, like Blockly", () => {
    const { frames } = forProgram(5, 2, 1);
    const values = frames.filter((f) => f.blockId === "for_loop").map((f) => f.vars.i);
    expect(values).toEqual([5, 4, 3, 2]);
  });

  it("if/else takes the then-branch only when the condition holds", () => {
    const { frames } = ifElseProgram("lessThan5");
    const checks = frames.filter((f) => f.blockId === "if_check");
    expect(checks.map((f) => f.condition)).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
      false,
    ]);
    const leds = last(frames).leds;
    expect(leds.slice(0, 5).every((c) => c === BLUE)).toBe(true);
    expect(leds.slice(5).every((c) => c === ORANGE)).toBe(true);
  });

  it("while ends with a false condition check", () => {
    const { frames } = whileProgram(3);
    const checks = frames.filter((f) => f.blockId === "while_loop").map((f) => f.condition);
    expect(checks).toEqual([true, true, true, false]);
    expect(last(frames).blockId).toBe("while_loop");
    expect(litIndices(last(frames).leds)).toEqual([0, 1, 2]);
    expect(last(frames).leds[0]).toEqual(PURPLE);
  });

  it("while with limit 0 never runs the body", () => {
    const { frames } = whileProgram(0);
    expect(frames.some((f) => f.blockId === "while_pixel")).toBe(false);
  });

  it("every frame highlights a block that exists in the program", () => {
    const programs = [
      sequenceProgram(),
      repeatProgram(3),
      forProgram(0, 9, 2),
      ifElseProgram("even"),
      ifElseProgram("equals3"),
      whileProgram(3),
    ];
    for (const { workspace, frames } of programs) {
      const ids = new Set(collectBlockIds(workspace));
      for (const frame of frames.slice(1)) {
        expect(ids.has(frame.blockId as string)).toBe(true);
      }
    }
  });
});
