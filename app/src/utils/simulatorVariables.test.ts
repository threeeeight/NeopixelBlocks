import { describe, expect, it } from "vitest";
import { getUserVariableNames } from "./simulatorVariables";

describe("getUserVariableNames", () => {
  it("keeps workspace variables and drops loop helpers like i_inc", () => {
    const code = `var number_of_pixels = 64;
var number_of_pixels_minus_one = 63;
var i, hue;

var i_inc = 1;
for (i = 0; i <= 10; i += i_inc) {
  var i_end = 10;
}
`;
    expect(getUserVariableNames(code)).toEqual([
      "i",
      "hue",
      "number_of_pixels",
      "number_of_pixels_minus_one",
    ]);
  });

  it("still lists the built-in pixel variables when the program has none", () => {
    expect(getUserVariableNames("await show();\n")).toEqual([
      "number_of_pixels",
      "number_of_pixels_minus_one",
    ]);
  });
});
