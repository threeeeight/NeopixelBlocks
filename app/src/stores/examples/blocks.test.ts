import { describe, expect, it } from "vitest";
import { clear, delay, seq, show } from "./blocks";

/** Block types along a `next` chain. */
function chainTypes(block: { type: string; next?: unknown }): string[] {
  const next = (block.next as { block: typeof block } | undefined)?.block;
  return [block.type, ...(next ? chainTypes(next) : [])];
}

describe("seq", () => {
  it("links single statements in order", () => {
    expect(chainTypes(seq(clear(), show(), delay(10)))).toEqual([
      "neopixel_clear",
      "neopixel_show",
      "neopixel_delay",
    ]);
  });

  it("appends after an existing chain instead of replacing its tail", () => {
    const first = seq(clear(), show());
    const second = seq(delay(10), show());
    expect(chainTypes(seq(first, second))).toEqual([
      "neopixel_clear",
      "neopixel_show",
      "neopixel_delay",
      "neopixel_show",
    ]);
  });
});
