import type { Block, Workspace } from "blockly";
import { CodeGenerator, Names, utils, Variables } from "blockly";
import type { ColorOrder, StripConfig } from "../../stores/app";
import { PIXEL_COUNT_VARIABLES } from "./Blockly";

export const DEFAULT_ARDUINO_STRIP_CONFIG: StripConfig = {
  pin: 2,
  pixelCount: 64,
  colorOrder: "GRB",
};

const COLOR_ORDER_FLAGS: Record<ColorOrder, string> = {
  RGB: "NEO_RGB",
  RBG: "NEO_RBG",
  GRB: "NEO_GRB",
  GBR: "NEO_GBR",
  BRG: "NEO_BRG",
  BGR: "NEO_BGR",
};

export function neoPixelColorOrderFlag(colorOrder: ColorOrder): string {
  return COLOR_ORDER_FLAGS[colorOrder] ?? "NEO_GRB";
}

export function sketchFilename(name: string): string {
  const base = name.replace(/[^\w.-]+/g, "_").replace(/^_+|_+$/g, "") || "program";
  return base.toLowerCase().endsWith(".ino") ? base : `${base}.ino`;
}

const Order = {
  ATOMIC: 0,
  UNARY: 1,
  MULTIPLICATIVE: 2,
  ADDITIVE: 3,
  SHIFT: 4,
  RELATIONAL: 5,
  EQUALITY: 6,
  BITWISE_AND: 7,
  BITWISE_XOR: 8,
  BITWISE_OR: 9,
  LOGICAL_AND: 10,
  LOGICAL_OR: 11,
  CONDITIONAL: 12,
  ASSIGNMENT: 13,
  NONE: 99,
} as const;

type Order = (typeof Order)[keyof typeof Order];

const RESERVED_WORDS = [
  "alignas,alignof,and,and_eq,asm,auto,bitand,bitor,bool,break,case,catch,char",
  "class,compl,const,constexpr,const_cast,continue,decltype,default,delete,do",
  "double,dynamic_cast,else,enum,explicit,export,extern,false,float,for,friend",
  "goto,if,inline,int,long,mutable,namespace,new,noexcept,not,not_eq,nullptr",
  "operator,or,or_eq,private,protected,public,register,reinterpret_cast,return",
  "short,signed,sizeof,static,static_assert,static_cast,struct,switch,template",
  "this,thread_local,throw,true,try,typedef,typeid,typename,union,unsigned",
  "using,virtual,void,volatile,wchar_t,while,xor,xor_eq",
  "setup,loop,strip,PIN,NUM_PIXELS,delay,pinMode,digitalWrite,digitalRead",
  "analogRead,analogWrite,HIGH,LOW,INPUT,OUTPUT,INPUT_PULLUP,LED_BUILTIN",
  "Serial,String,random,randomSeed,map,constrain,min,max,abs,round,ceil,floor",
  "pow,sqrt,sin,cos,tan,Adafruit_NeoPixel,NEO_RGB,NEO_RBG,NEO_GRB,NEO_GBR",
  "NEO_BRG,NEO_BGR,NEO_KHZ800,NEO_KHZ400,begin,show,clear,fill,setPixelColor",
  "Color,numPixels,setBrightness",
].join(",");

function isNumber(code: string): boolean {
  return utils.string.isNumber(code);
}

function isBuiltInPixelVariable(block: Block): boolean {
  const variable = block.workspace.getVariableById(block.getFieldValue("VAR"));
  return variable
    ? PIXEL_COUNT_VARIABLES.includes(variable.getName() as (typeof PIXEL_COUNT_VARIABLES)[number])
    : false;
}

class ArduinoGenerator extends CodeGenerator {
  stripConfig: StripConfig = DEFAULT_ARDUINO_STRIP_CONFIG;

  constructor() {
    super("Arduino");
    this.INDENT = "  ";
    this.isInitialized = false;
    this.addReservedWords(RESERVED_WORDS);
    registerArduinoBlocks(this);
  }

  setDefinition(key: string, code: string) {
    this.definitions_[key] = code;
  }

  nameDb(): Names {
    if (!this.nameDB_) {
      throw new Error("Arduino generator is not initialized");
    }
    return this.nameDB_;
  }

  init(workspace: Workspace) {
    super.init(workspace);
    if (this.nameDB_) {
      this.nameDB_.reset();
    } else {
      this.nameDB_ = new Names(this.RESERVED_WORDS_);
    }
    this.nameDB_.setVariableMap(workspace.getVariableMap());
    this.nameDB_.populateVariables(workspace);
    this.nameDB_.populateProcedures(workspace);

    const declarations: string[] = [];
    for (const name of Variables.allDeveloperVariables(workspace)) {
      declarations.push(
        `long ${this.nameDB_.getName(name, Names.NameType.DEVELOPER_VARIABLE)} = 0;`,
      );
    }
    for (const variable of Variables.allUsedVarModels(workspace)) {
      const userName = variable.getName();
      const legalName = this.nameDB_.getName(variable.getId(), Names.NameType.VARIABLE);
      if (PIXEL_COUNT_VARIABLES.includes(userName as (typeof PIXEL_COUNT_VARIABLES)[number])) {
        continue;
      }
      declarations.push(`long ${legalName} = 0;`);
    }
    if (declarations.length) {
      this.definitions_.variables = declarations.join("\n");
    }
    this.isInitialized = true;
  }

  finish(code: string) {
    const definitions = { ...this.definitions_ };
    super.finish(code);
    this.isInitialized = false;
    this.nameDB_?.reset();

    const pin = this.stripConfig.pin;
    const pixelCount =
      Number.isInteger(this.stripConfig.pixelCount) && this.stripConfig.pixelCount > 0
        ? this.stripConfig.pixelCount
        : 64;
    const colorFlag = neoPixelColorOrderFlag(this.stripConfig.colorOrder);
    const [pixelCountName, lastPixelIndexName] = PIXEL_COUNT_VARIABLES;
    const helpers = Object.entries(definitions)
      .filter(([key]) => key !== "variables")
      .map(([, value]) => value)
      .filter(Boolean);
    const body = code.trim()
      ? this.prefixLines(code.trim(), this.INDENT)
      : `${this.INDENT}// Add blocks to generate a program.\n`;

    return `/*
 * Generated by Neopixel Blocks
 *
 * 1. Install "Adafruit NeoPixel" from the Arduino Library Manager.
 * 2. Select your board and port, then upload.
 *
 * Pin, pixel count, and color order come from Device settings.
 */

#include <Adafruit_NeoPixel.h>

#define PIN ${pin}
#define NUM_PIXELS ${pixelCount}

Adafruit_NeoPixel strip(NUM_PIXELS, PIN, ${colorFlag} + NEO_KHZ800);

const long ${pixelCountName} = NUM_PIXELS;
const long ${lastPixelIndexName} = NUM_PIXELS - 1;
${definitions.variables ? `\n${definitions.variables}\n` : ""}${
  helpers.length ? `\n${helpers.join("\n\n")}\n` : ""
}
void setup() {
  strip.begin();
  strip.clear();
  strip.show();
  randomSeed(analogRead(0));
${body ? `\n${body}` : ""}}

void loop() {
}
`;
  }

  scrubNakedValue(line: string) {
    return `${line};\n`;
  }

  scrub_(block: Block, code: string, thisOnly?: boolean) {
    let commentCode = "";
    if (!block.outputConnection?.targetConnection) {
      const comment = block.getCommentText();
      if (comment) {
        commentCode += this.prefixLines(`${comment}\n`, "// ");
      }
    }
    const nextCode = thisOnly ? "" : this.blockToCode(block.nextConnection?.targetBlock() ?? null);
    return commentCode + code + nextCode;
  }
}

function registerArduinoBlocks(generator: ArduinoGenerator) {
  generator.forBlock.math_number = (block) => {
    const number = Number(block.getFieldValue("NUM"));
    return [String(number), number >= 0 ? Order.ATOMIC : Order.UNARY];
  };

  generator.forBlock.math_arithmetic = (block) => {
    const operators: Record<string, [string | null, Order]> = {
      ADD: [" + ", Order.ADDITIVE],
      MINUS: [" - ", Order.ADDITIVE],
      MULTIPLY: [" * ", Order.MULTIPLICATIVE],
      DIVIDE: [" / ", Order.MULTIPLICATIVE],
      POWER: [null, Order.NONE],
    };
    const [operator, order] = operators[block.getFieldValue("OP")] ?? [" + ", Order.ADDITIVE];
    const a = generator.valueToCode(block, "A", order) || "0";
    const b = generator.valueToCode(block, "B", order) || "0";
    if (!operator) {
      return [`pow(${a}, ${b})`, Order.ATOMIC];
    }
    return [a + operator + b, order];
  };

  generator.forBlock.math_round = (block) => {
    const argument = generator.valueToCode(block, "NUM", Order.NONE) || "0";
    const functions: Record<string, string> = {
      ROUND: "round",
      ROUNDUP: "ceil",
      ROUNDDOWN: "floor",
    };
    const fn = functions[block.getFieldValue("OP")] ?? "round";
    return [`(long) ${fn}(${argument})`, Order.ATOMIC];
  };

  generator.forBlock.math_random_int = (block) => {
    const from = generator.valueToCode(block, "FROM", Order.NONE) || "0";
    const to = generator.valueToCode(block, "TO", Order.NONE) || "0";
    const functionName = generator.provideFunction_(
      "mathRandomInt",
      `long ${generator.FUNCTION_NAME_PLACEHOLDER_}(long a, long b) {
  if (a > b) {
    long swap = a;
    a = b;
    b = swap;
  }
  return random(a, b + 1);
}`,
    );
    return [`${functionName}(${from}, ${to})`, Order.ATOMIC];
  };

  generator.forBlock.math_number_property = (block) => {
    const property = block.getFieldValue("PROPERTY");
    if (property === "PRIME") {
      const number = generator.valueToCode(block, "NUMBER_TO_CHECK", Order.NONE) || "0";
      const functionName = generator.provideFunction_(
        "mathIsPrime",
        `bool ${generator.FUNCTION_NAME_PLACEHOLDER_}(long n) {
  if (n == 2 || n == 3) {
    return true;
  }
  if (n <= 1 || n % 2 == 0 || n % 3 == 0) {
    return false;
  }
  for (long x = 6; x - 1 <= sqrt(n); x += 6) {
    if (n % (x - 1) == 0 || n % (x + 1) == 0) {
      return false;
    }
  }
  return true;
}`,
      );
      return [`${functionName}(${number})`, Order.ATOMIC];
    }
    if (property === "DIVISIBLE_BY") {
      const number = generator.valueToCode(block, "NUMBER_TO_CHECK", Order.NONE) || "0";
      const divisor = generator.valueToCode(block, "DIVISOR", Order.NONE) || "0";
      const functionName = generator.provideFunction_(
        "mathIsDivisibleBy",
        `bool ${generator.FUNCTION_NAME_PLACEHOLDER_}(long n, long divisor) {
  return divisor != 0 && n % divisor == 0;
}`,
      );
      return [`${functionName}(${number}, ${divisor})`, Order.ATOMIC];
    }
    if (property === "POSITIVE" || property === "NEGATIVE") {
      const number = generator.valueToCode(block, "NUMBER_TO_CHECK", Order.RELATIONAL) || "0";
      return [`${number} ${property === "POSITIVE" ? ">" : "<"} 0`, Order.RELATIONAL];
    }
    if (property === "WHOLE") {
      const number = generator.valueToCode(block, "NUMBER_TO_CHECK", Order.NONE) || "0";
      return [`fmod(${number}, 1) == 0`, Order.EQUALITY];
    }
    // EVEN / ODD: cast to long so % also works on float expressions (e.g. pow()).
    const number = generator.valueToCode(block, "NUMBER_TO_CHECK", Order.NONE) || "0";
    const comparison = property === "ODD" ? "!=" : "==";
    return [`((long) (${number})) % 2 ${comparison} 0`, Order.EQUALITY];
  };

  generator.forBlock.math_change = (block) => {
    if (isBuiltInPixelVariable(block)) {
      return "// Built-in pixel variables are read-only.\n";
    }
    const delta = generator.valueToCode(block, "DELTA", Order.ADDITIVE) || "0";
    const name = generator.getVariableName(block.getFieldValue("VAR"));
    return `${name} += ${delta};\n`;
  };

  generator.forBlock.logic_compare = (block) => {
    const operators: Record<string, [string, Order]> = {
      EQ: ["==", Order.EQUALITY],
      NEQ: ["!=", Order.EQUALITY],
      LT: ["<", Order.RELATIONAL],
      LTE: ["<=", Order.RELATIONAL],
      GT: [">", Order.RELATIONAL],
      GTE: [">=", Order.RELATIONAL],
    };
    const [operator, order] = operators[block.getFieldValue("OP")] ?? ["==", Order.EQUALITY];
    const a = generator.valueToCode(block, "A", order) || "0";
    const b = generator.valueToCode(block, "B", order) || "0";
    return [`${a} ${operator} ${b}`, order];
  };

  generator.forBlock.logic_operation = (block) => {
    const isAnd = block.getFieldValue("OP") === "AND";
    const operator = isAnd ? "&&" : "||";
    const order = isAnd ? Order.LOGICAL_AND : Order.LOGICAL_OR;
    let a = generator.valueToCode(block, "A", order);
    let b = generator.valueToCode(block, "B", order);
    if (!a && !b) {
      a = b = "false";
    } else {
      const fallback = isAnd ? "true" : "false";
      a ||= fallback;
      b ||= fallback;
    }
    return [`${a} ${operator} ${b}`, order];
  };

  generator.forBlock.logic_boolean = (block) => [
    block.getFieldValue("BOOL") === "TRUE" ? "true" : "false",
    Order.ATOMIC,
  ];

  generator.forBlock.controls_if = (block) => {
    let index = 0;
    let code = "";
    do {
      const condition = generator.valueToCode(block, `IF${index}`, Order.NONE) || "false";
      const branch = generator.statementToCode(block, `DO${index}`);
      code += `${index > 0 ? " else " : ""}if (${condition}) {\n${branch}}`;
      index += 1;
    } while (block.getInput(`IF${index}`));
    if (block.getInput("ELSE")) {
      code += ` else {\n${generator.statementToCode(block, "ELSE")}}`;
    }
    return `${code}\n`;
  };

  generator.forBlock.controls_repeat_ext = (block) => {
    const times =
      (block.getField("TIMES")
        ? String(Number(block.getFieldValue("TIMES")))
        : generator.valueToCode(block, "TIMES", Order.ASSIGNMENT)) || "0";
    let branch = generator.statementToCode(block, "DO");
    branch = generator.addLoopTrap(branch, block);
    const count = generator.nameDb().getDistinctName("count", Names.NameType.VARIABLE);
    let prefix = "";
    let end = times;
    if (!/^\w+$/.test(times) && !isNumber(times)) {
      end = generator.nameDb().getDistinctName("repeat_end", Names.NameType.VARIABLE);
      prefix = `long ${end} = ${times};\n`;
    }
    return `${prefix}for (long ${count} = 0; ${count} < ${end}; ${count}++) {\n${branch}}\n`;
  };

  generator.forBlock.controls_whileUntil = (block) => {
    const until = block.getFieldValue("MODE") === "UNTIL";
    let condition =
      generator.valueToCode(block, "BOOL", until ? Order.UNARY : Order.NONE) || "false";
    let branch = generator.statementToCode(block, "DO");
    branch = generator.addLoopTrap(branch, block);
    if (until) {
      condition = `!${condition}`;
    }
    return `while (${condition}) {\n${branch}}\n`;
  };

  generator.forBlock.controls_for = (block) => {
    const variable = generator.getVariableName(block.getFieldValue("VAR"));
    const from = generator.valueToCode(block, "FROM", Order.ASSIGNMENT) || "0";
    const to = generator.valueToCode(block, "TO", Order.ASSIGNMENT) || "0";
    const by = generator.valueToCode(block, "BY", Order.ASSIGNMENT) || "1";
    let branch = generator.statementToCode(block, "DO");
    branch = generator.addLoopTrap(branch, block);

    if (isNumber(from) && isNumber(to) && isNumber(by)) {
      const increasing = Number(from) <= Number(to);
      const step = Math.abs(Number(by));
      const comparison = increasing ? " <= " : " >= ";
      const increment =
        step === 1 ? (increasing ? "++" : "--") : increasing ? ` += ${step}` : ` -= ${step}`;
      return `for (${variable} = ${from}; ${variable}${comparison}${to}; ${variable}${increment}) {\n${branch}}\n`;
    }

    let start = from;
    let prefix = "";
    if (!/^\w+$/.test(from) && !isNumber(from)) {
      start = generator.nameDb().getDistinctName(`${variable}_start`, Names.NameType.VARIABLE);
      prefix += `long ${start} = ${from};\n`;
    }
    let end = to;
    if (!/^\w+$/.test(to) && !isNumber(to)) {
      end = generator.nameDb().getDistinctName(`${variable}_end`, Names.NameType.VARIABLE);
      prefix += `long ${end} = ${to};\n`;
    }
    const increment = generator
      .nameDb()
      .getDistinctName(`${variable}_inc`, Names.NameType.VARIABLE);
    prefix += isNumber(by)
      ? `long ${increment} = ${Math.abs(Number(by))};\n`
      : `long ${increment} = abs(${by});\n`;
    prefix += `if (${start} > ${end}) {\n${generator.INDENT}${increment} = -${increment};\n}\n`;
    return `${prefix}for (${variable} = ${start}; ${increment} >= 0 ? ${variable} <= ${end} : ${variable} >= ${end}; ${variable} += ${increment}) {\n${branch}}\n`;
  };

  generator.forBlock.variables_get = (block) => [
    generator.getVariableName(block.getFieldValue("VAR")),
    Order.ATOMIC,
  ];

  generator.forBlock.variables_set = (block) => {
    if (isBuiltInPixelVariable(block)) {
      return "// Built-in pixel variables are read-only.\n";
    }
    const value = generator.valueToCode(block, "VALUE", Order.ASSIGNMENT) || "0";
    return `${generator.getVariableName(block.getFieldValue("VAR"))} = ${value};\n`;
  };

  generator.forBlock.procedures_defreturn = (block) => {
    const name = generator.getProcedureName(block.getFieldValue("NAME"));
    const args = block.getVars().map((variable) => `long ${generator.getVariableName(variable)}`);
    const body = block.getInput("STACK") ? generator.statementToCode(block, "STACK") : "";
    const returnValue = block.getInput("RETURN")
      ? generator.valueToCode(block, "RETURN", Order.NONE)
      : "";
    const returnType = returnValue ? "long" : "void";
    const returnLine = returnValue ? `${generator.INDENT}return ${returnValue};\n` : "";
    const definition = `${returnType} ${name}(${args.join(", ")}) {\n${body}${returnLine}}`;
    generator.setDefinition(`%${name}`, generator.scrub_(block, definition, true));
    return null;
  };
  generator.forBlock.procedures_defnoreturn = generator.forBlock.procedures_defreturn;

  generator.forBlock.procedures_callreturn = (block) => {
    const name = generator.getProcedureName(block.getFieldValue("NAME"));
    const args = block
      .getVars()
      .map((_, index) => generator.valueToCode(block, `ARG${index}`, Order.NONE) || "0");
    return [`${name}(${args.join(", ")})`, Order.ATOMIC];
  };

  generator.forBlock.procedures_callnoreturn = (block) => {
    const call = generator.forBlock.procedures_callreturn?.(block, generator);
    return `${Array.isArray(call) ? call[0] : "/* missing call */"};\n`;
  };

  generator.forBlock.procedures_ifreturn = (block) => {
    const condition = generator.valueToCode(block, "CONDITION", Order.NONE) || "false";
    const hasReturn = (block as Block & { hasReturnValue_?: boolean }).hasReturnValue_;
    const value = hasReturn ? generator.valueToCode(block, "VALUE", Order.NONE) || "0" : "";
    const returnLine = hasReturn ? `return ${value};` : "return;";
    return `if (${condition}) {\n${generator.INDENT}${returnLine}\n}\n`;
  };

  generator.forBlock.neopixel_set_pixel = (block) => {
    const index = generator.valueToCode(block, "INDEX", Order.NONE) || "0";
    const r = generator.valueToCode(block, "R", Order.NONE) || "0";
    const g = generator.valueToCode(block, "G", Order.NONE) || "0";
    const b = generator.valueToCode(block, "B", Order.NONE) || "0";
    return `strip.setPixelColor(${index}, strip.Color(${r}, ${g}, ${b}));\n`;
  };

  generator.forBlock.neopixel_set_all_pixels = (block) => {
    const r = generator.valueToCode(block, "R", Order.NONE) || "0";
    const g = generator.valueToCode(block, "G", Order.NONE) || "0";
    const b = generator.valueToCode(block, "B", Order.NONE) || "0";
    return `strip.fill(strip.Color(${r}, ${g}, ${b}));\n`;
  };

  generator.forBlock.neopixel_show = () => "strip.show();\n";
  generator.forBlock.neopixel_clear = () => "strip.clear();\n";

  generator.forBlock.neopixel_delay = (block) => {
    const ms = generator.valueToCode(block, "MS", Order.NONE) || "0";
    return `delay(${ms});\n`;
  };

  generator.forBlock.neopixel_program = (block) => {
    const setup = generator.statementToCode(block, "SETUP");
    const loop = generator.statementToCode(block, "LOOP");
    return `${setup}${loop}`;
  };
}

const arduinoGenerator = new ArduinoGenerator();

export function generateArduinoSketch(
  workspace: Workspace,
  config: StripConfig = DEFAULT_ARDUINO_STRIP_CONFIG,
): string {
  arduinoGenerator.stripConfig = config;
  return arduinoGenerator.workspaceToCode(workspace);
}
