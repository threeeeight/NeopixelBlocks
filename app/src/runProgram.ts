export const STOPPED_BY_USER = "Stopped by user";

export type StopSignal = {
  readonly stopped: boolean;
};

export type ProgramApis = {
  setPixelColor: (index: number, r: number, g: number, b: number) => Promise<void> | void;
  setColor: (r: number, g: number, b: number) => Promise<void> | void;
  clear: () => Promise<void> | void;
  show: () => Promise<void> | void;
  delay: (ms: number) => Promise<void>;
  registerSync?: (fn: () => Record<string, unknown>) => void;
};

export function interruptibleDelay(ms: number, signal: StopSignal, interval = 50): Promise<void> {
  return new Promise((resolve, reject) => {
    let elapsed = 0;
    const timer = setInterval(() => {
      if (signal.stopped) {
        clearInterval(timer);
        reject(new Error(STOPPED_BY_USER));
        return;
      }
      elapsed += interval;
      if (elapsed >= ms) {
        clearInterval(timer);
        resolve();
      }
    }, interval);
  });
}

export async function runGeneratedProgram(options: {
  code: string;
  apis: ProgramApis;
  prelude?: string;
}): Promise<"completed" | "stopped"> {
  const { code, apis, prelude = "" } = options;
  const asyncCode = `(async function() {\n${prelude}${code}\n})()`;
  const argNames = ["setPixelColor", "setColor", "clear", "show", "delay"];
  const argValues: unknown[] = [
    apis.setPixelColor,
    apis.setColor,
    apis.clear,
    apis.show,
    apis.delay,
  ];
  if (apis.registerSync) {
    argNames.push("registerSync");
    argValues.push(apis.registerSync);
  }

  try {
    await new Function(...argNames, `return ${asyncCode}`)(...argValues);
    return "completed";
  } catch (error) {
    if (error instanceof Error && error.message === STOPPED_BY_USER) {
      return "stopped";
    }
    throw error;
  }
}

function throwIfStopped(signal: StopSignal) {
  if (signal.stopped) throw new Error(STOPPED_BY_USER);
}

export function createDeviceHost(
  queueSend: (data: Record<string, unknown>) => Promise<void> | void,
  signal: StopSignal,
): ProgramApis {
  return {
    setPixelColor: async (index, r, g, b) => {
      throwIfStopped(signal);
      await queueSend({ cmd: "setPixelColor", index, r, g, b });
    },
    setColor: async (r, g, b) => {
      throwIfStopped(signal);
      await queueSend({ cmd: "setColor", r, g, b });
    },
    clear: async () => {
      throwIfStopped(signal);
      await queueSend({ cmd: "clear" });
    },
    show: async () => {
      throwIfStopped(signal);
      await queueSend({ cmd: "show" });
    },
    delay: (ms) => interruptibleDelay(ms, signal),
  };
}

export function createSimulatorHost(
  helpers: {
    setSimulatorPixelColor: (index: number, r: number, g: number, b: number) => void;
    setSimulatorColor: (r: number, g: number, b: number) => void;
    clearSimulator: () => void;
    simulatorShow: () => void;
  },
  signal: StopSignal,
  flushVars: () => void,
): ProgramApis {
  return {
    setPixelColor: async (index, r, g, b) => {
      flushVars();
      throwIfStopped(signal);
      helpers.setSimulatorPixelColor(index, r, g, b);
    },
    setColor: async (r, g, b) => {
      flushVars();
      throwIfStopped(signal);
      helpers.setSimulatorColor(r, g, b);
    },
    clear: async () => {
      flushVars();
      throwIfStopped(signal);
      helpers.clearSimulator();
    },
    show: async () => {
      flushVars();
      throwIfStopped(signal);
      helpers.simulatorShow();
    },
    delay: async (ms) => {
      flushVars();
      await interruptibleDelay(ms, signal);
    },
  };
}
