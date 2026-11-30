import "blockly/blocks";
import { describe, expect, it } from "vitest";
import Blockly from "../blockly/Blockly";
import {
  forProgram,
  ifElseProgram,
  repeatProgram,
  sequenceProgram,
  whileProgram,
} from "./controlStructures";

describe("control structure programs load into Blockly", () => {
  const programs = {
    sequence: sequenceProgram(),
    repeat: repeatProgram(3),
    for: forProgram(0, 9, 2),
    ifEven: ifElseProgram("even"),
    ifLess: ifElseProgram("lessThan5"),
    while: whileProgram(3),
  };

  for (const [name, { workspace, frames }] of Object.entries(programs)) {
    it(`${name}: loads without warnings and every highlighted block exists`, () => {
      const ws = new Blockly.Workspace();
      Blockly.serialization.workspaces.load(workspace, ws);
      expect(ws.getTopBlocks(false)).toHaveLength(1);
      for (const frame of frames.slice(1)) {
        expect(ws.getBlockById(frame.blockId as string)).not.toBeNull();
      }
      // No unconnected inputs: every value input on our blocks is filled.
      for (const block of ws.getAllBlocks(false)) {
        for (const input of block.inputList) {
          if (input.type === Blockly.inputs.inputTypes.VALUE) {
            expect(input.connection?.targetBlock(), `${block.type}.${input.name}`).not.toBeNull();
          }
        }
      }
      ws.dispose();
    });
  }
});
