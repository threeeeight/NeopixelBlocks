// Ready-made animations shown on the landing screen and in the Open dialog.
// Every example loops forever and adapts to any strip length.
import {
  clear,
  compare,
  count,
  delay,
  forever,
  ifElse,
  lastPixel,
  math,
  pixelCount,
  program,
  random,
  repeat,
  roundDown,
  seq,
  setAll,
  setPixel,
  setVariable,
  show,
  variable,
} from "./blocks";

export type Example = {
  id: string;
  /** i18n keys: example_<id>_name, example_<id>_description */
  nameKey: string;
  descriptionKey: string;
  concepts: Concept[];
  /** CSS colors for the card thumbnail (a row of LEDs). */
  colors: string[];
  content: object;
};

const I = { name: "i", id: "ex_i" };
const BRIGHTNESS = { name: "brightness", id: "ex_brightness" };
const HALF = { name: "half", id: "ex_half" };

const chase = program(
  forever(
    count(
      I.id,
      0,
      lastPixel(),
      1,
      clear(),
      setPixel(variable(I.id), 255, 80, 0),
      show(),
      delay(40),
    ),
  ),
  [I],
);

const blink = program(
  forever(setAll(255, 255, 255), show(), delay(500), clear(), show(), delay(500)),
);

const STEP_COLORS: [number, number, number][] = [
  [255, 0, 0],
  [255, 120, 0],
  [255, 220, 0],
  [0, 200, 0],
  [0, 60, 255],
  [150, 0, 255],
];
const colorSteps = program(
  forever(...STEP_COLORS.flatMap(([r, g, b]) => [setAll(r, g, b), show(), delay(600)])),
);

const breathe = program(
  forever(
    count(BRIGHTNESS.id, 0, 255, 5, setAll(0, 0, variable(BRIGHTNESS.id)), show(), delay(20)),
    count(BRIGHTNESS.id, 255, 0, 5, setAll(0, 0, variable(BRIGHTNESS.id)), show(), delay(20)),
  ),
  [BRIGHTNESS],
);

const sparkle = program(
  forever(
    repeat(
      30,
      setPixel(random(0, lastPixel()), random(0, 255), random(0, 255), random(0, 255)),
      show(),
      delay(60),
    ),
    clear(),
  ),
);

const fill = (r: number, g: number, b: number) =>
  seq(
    count(I.id, 0, lastPixel(), 1, setPixel(variable(I.id), r, g, b), show(), delay(40)),
    delay(300),
  );
const fillUp = program(forever(fill(0, 200, 80), fill(120, 0, 255)), [I]);

/** One loop over all pixels: the first half gets one color, the rest the other. */
const halves = (first: [number, number, number], second: [number, number, number]) =>
  seq(
    count(
      I.id,
      0,
      lastPixel(),
      1,
      ifElse(
        compare("LT", variable(I.id), variable(HALF.id)),
        setPixel(variable(I.id), ...first),
        setPixel(variable(I.id), ...second),
      ),
    ),
    show(),
    delay(300),
  );
const RED: [number, number, number] = [255, 0, 0];
const BLUE: [number, number, number] = [0, 0, 255];
const police = program(
  seq(
    setVariable(HALF.id, math("DIVIDE", pixelCount(), 2)),
    forever(halves(RED, BLUE), halves(BLUE, RED)),
  ),
  [I, HALF],
);

/** 0..255 across the strip, from the pixel index. */
const ramp = () => roundDown(math("DIVIDE", math("MULTIPLY", variable(I.id), 255), pixelCount()));
const gradient = program(
  forever(
    count(
      I.id,
      0,
      lastPixel(),
      1,
      setPixel(variable(I.id), ramp(), 0, math("MINUS", 255, ramp())),
      show(),
      delay(30),
    ),
    delay(800),
    count(
      I.id,
      0,
      lastPixel(),
      1,
      setPixel(variable(I.id), math("MINUS", 255, ramp()), 0, ramp()),
      show(),
      delay(30),
    ),
    delay(800),
  ),
  [I],
);

/** Programming ideas an example shows; i18n key: concept_<name>. */
export type Concept =
  | "sequence"
  | "delay"
  | "loops"
  | "conditions"
  | "variables"
  | "random"
  | "math";

const example = (id: string, concepts: Concept[], colors: string[], content: object): Example => ({
  id,
  nameKey: `example_${id}_name`,
  descriptionKey: `example_${id}_description`,
  concepts,
  colors,
  content,
});

/** Ordered from simplest to most advanced. */
export const EXAMPLES: Example[] = [
  example("blink", ["sequence", "delay"], ["#fff", "#fff", "#fff", "#fff", "#fff", "#fff"], blink),
  example(
    "color_steps",
    ["sequence", "delay"],
    ["#ff0000", "#ff7800", "#ffdc00", "#00c800", "#003cff", "#9600ff"],
    colorSteps,
  ),
  example("chase", ["loops"], ["#333", "#333", "#ff5000", "#333", "#333", "#333"], chase),
  example(
    "fill_up",
    ["loops"],
    ["#00c850", "#00c850", "#00c850", "#00c850", "#333", "#333"],
    fillUp,
  ),
  example(
    "breathe",
    ["loops", "variables"],
    ["#000033", "#000066", "#0000aa", "#0000ff", "#0000aa", "#000066"],
    breathe,
  ),
  example(
    "sparkle",
    ["loops", "random"],
    ["#333", "#ff3cb4", "#333", "#3cf0ff", "#ffd200", "#333"],
    sparkle,
  ),
  example(
    "police",
    ["loops", "conditions"],
    ["#ff0000", "#ff0000", "#ff0000", "#0000ff", "#0000ff", "#0000ff"],
    police,
  ),
  example(
    "gradient",
    ["loops", "math"],
    ["#ff0000", "#cc0033", "#990066", "#660099", "#3300cc", "#0000ff"],
    gradient,
  ),
];
