import { getPlatform, type Platform } from "./getPlatform";
import { isTauri } from "./isTauri";

export type ConnectionMode = "websocket" | "serial";

export type ConnectionChoice =
  | { mode: "websocket" }
  | { mode: "serial"; port: SerialPort }
  | { mode: "serial"; path: string };

export interface ConnectionModeEnv {
  isTauri: boolean;
  platform: Platform;
  protocol: string;
  hostname: string;
  hasWebSerial: boolean;
}

export function detectConnectionModeEnv(): ConnectionModeEnv {
  return {
    isTauri: isTauri(),
    platform: getPlatform(),
    protocol: typeof location === "undefined" ? "http:" : location.protocol,
    hostname: typeof location === "undefined" ? "" : location.hostname,
    hasWebSerial: typeof navigator !== "undefined" && navigator.serial !== undefined,
  };
}

export function getAvailableConnectionModes(
  env: ConnectionModeEnv = detectConnectionModeEnv(),
): ConnectionMode[] {
  if (env.isTauri) {
    if (env.platform === "ios" || env.platform === "android") {
      return ["websocket"];
    }
    return ["websocket", "serial"];
  }

  const isLocalhost = env.hostname === "localhost" || env.hostname === "127.0.0.1";
  if (isLocalhost) {
    return env.hasWebSerial ? ["websocket", "serial"] : ["websocket"];
  }

  if (env.protocol === "https:" && env.hasWebSerial) {
    return ["serial"];
  }

  return ["websocket"];
}

export function isNativeSerialAvailable(
  env: ConnectionModeEnv = detectConnectionModeEnv(),
): boolean {
  return env.isTauri && env.platform !== "ios" && env.platform !== "android";
}
