import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createDeviceHost,
  createSimulatorHost,
  interruptibleDelay,
  runGeneratedProgram,
} from "./runProgram";

describe("runGeneratedProgram", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("sends device commands in order", async () => {
    const sent: Record<string, unknown>[] = [];
    const signal = { stopped: false };
    const result = await runGeneratedProgram({
      code: "await setPixelColor(1, 2, 3, 4);\nawait show();\n",
      apis: createDeviceHost(async (message) => {
        sent.push(message);
      }, signal),
    });

    expect(result).toBe("completed");
    expect(sent).toEqual([{ cmd: "setPixelColor", index: 1, r: 2, g: 3, b: 4 }, { cmd: "show" }]);
  });

  it("stops during delay and does not call later APIs", async () => {
    vi.useFakeTimers();
    const sent: Record<string, unknown>[] = [];
    const signal = { stopped: false };
    const run = runGeneratedProgram({
      code: "await delay(1000);\nawait show();\n",
      apis: createDeviceHost(async (message) => {
        sent.push(message);
      }, signal),
    });

    signal.stopped = true;
    await vi.advanceTimersByTimeAsync(50);
    await expect(run).resolves.toBe("stopped");
    expect(sent).toEqual([]);
  });

  it("drives simulator pixel and show callbacks", async () => {
    const calls: string[] = [];
    const signal = { stopped: false };
    const result = await runGeneratedProgram({
      code: "await setPixelColor(0, 1, 2, 3);\nawait show();\n",
      apis: createSimulatorHost(
        {
          setSimulatorPixelColor: (index, r, g, b) => {
            calls.push(`pixel:${index}:${r}:${g}:${b}`);
          },
          setSimulatorColor: () => {
            calls.push("color");
          },
          clearSimulator: () => {
            calls.push("clear");
          },
          simulatorShow: () => {
            calls.push("show");
          },
        },
        signal,
        () => {
          calls.push("flush");
        },
      ),
    });

    expect(result).toBe("completed");
    expect(calls).toEqual(["flush", "pixel:0:1:2:3", "flush", "show"]);
  });

  it("sends setColor and clear through the device host", async () => {
    const sent: Record<string, unknown>[] = [];
    const result = await runGeneratedProgram({
      code: "await setColor(9, 8, 7);\nawait clear();\n",
      apis: createDeviceHost(
        async (message) => {
          sent.push(message);
        },
        { stopped: false },
      ),
    });

    expect(result).toBe("completed");
    expect(sent).toEqual([{ cmd: "setColor", r: 9, g: 8, b: 7 }, { cmd: "clear" }]);
  });

  it("does not send device commands after stop", async () => {
    const sent: Record<string, unknown>[] = [];
    const result = await runGeneratedProgram({
      code: "await setPixelColor(0, 1, 2, 3);\nawait show();\n",
      apis: createDeviceHost(
        async (message) => {
          sent.push(message);
        },
        { stopped: true },
      ),
    });

    expect(result).toBe("stopped");
    expect(sent).toEqual([]);
  });

  it("rethrows unexpected execution errors", async () => {
    await expect(
      runGeneratedProgram({
        code: "throw new Error('bad program');\n",
        apis: createDeviceHost(async () => undefined, { stopped: false }),
      }),
    ).rejects.toThrow("bad program");
  });

  it("runs generated code that snapshots variables through registerSync", async () => {
    const snapshots: Record<string, unknown>[] = [];
    const apis = createDeviceHost(async () => undefined, { stopped: false });
    apis.registerSync = (fn) => {
      snapshots.push(fn());
    };

    const result = await runGeneratedProgram({
      code: "var hue = 12;\nregisterSync(() => ({ hue }));\n",
      apis,
    });

    expect(result).toBe("completed");
    expect(snapshots).toEqual([{ hue: 12 }]);
  });

  it("drives simulator setColor and clear", async () => {
    const calls: string[] = [];
    const result = await runGeneratedProgram({
      code: "await setColor(1, 2, 3);\nawait clear();\n",
      apis: createSimulatorHost(
        {
          setSimulatorPixelColor: () => undefined,
          setSimulatorColor: (r, g, b) => {
            calls.push(`color:${r}:${g}:${b}`);
          },
          clearSimulator: () => {
            calls.push("clear");
          },
          simulatorShow: () => undefined,
        },
        { stopped: false },
        () => {
          calls.push("flush");
        },
      ),
    });

    expect(result).toBe("completed");
    expect(calls).toEqual(["flush", "color:1:2:3", "flush", "clear"]);
  });

  it("resolves interruptibleDelay when not stopped", async () => {
    vi.useFakeTimers();
    const delay = interruptibleDelay(100, { stopped: false });
    const assertion = expect(delay).resolves.toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
  });
});
