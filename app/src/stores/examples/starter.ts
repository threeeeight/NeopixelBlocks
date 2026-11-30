// Starter program shown to first-time users in the "Main" file, so the editor
// doesn't open on an empty canvas. Lights the strip pixel by pixel in blue.
// It uses the built-in number_of_pixels_minus_one variable, so it fits any strip.

const num = (n: number) => ({ shadow: { type: "math_number", fields: { NUM: n } } });

export const STARTER_PROGRAM = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        type: "neopixel_clear",
        x: 40,
        y: 40,
        next: {
          block: {
            type: "controls_for",
            fields: { VAR: { id: "starter_i" } },
            inputs: {
              FROM: num(0),
              TO: {
                block: {
                  type: "variables_get",
                  fields: { VAR: { id: "starter_last_pixel" } },
                },
              },
              BY: num(1),
              DO: {
                block: {
                  type: "neopixel_set_pixel",
                  inputs: {
                    INDEX: {
                      block: { type: "variables_get", fields: { VAR: { id: "starter_i" } } },
                    },
                    R: num(0),
                    G: num(0),
                    B: num(255),
                  },
                  next: {
                    block: {
                      type: "neopixel_show",
                      next: {
                        block: { type: "neopixel_delay", inputs: { MS: num(50) } },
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
  variables: [
    { name: "i", id: "starter_i" },
    { name: "number_of_pixels_minus_one", id: "starter_last_pixel" },
  ],
};
