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

  if (env.protocol === "https:") {
    // Browsers block ws:// connections from https pages (mixed content), so the
    // controller's local WebSocket can't be reached. Only Web Serial is left.
    return env.hasWebSerial ? ["serial"] : [];
  }

  return ["websocket"];
}

/** i18n key explaining why USB serial is greyed out in this environment. */
export function serialUnavailableReason(
  env: ConnectionModeEnv = detectConnectionModeEnv(),
): "serial_unavailable_insecure" | "serial_unavailable_browser" | "serial_unavailable" {
  if (env.isTauri) return "serial_unavailable";
  const isLocalhost = env.hostname === "localhost" || env.hostname === "127.0.0.1";
  // navigator.serial only exists on secure pages, so check the page first.
  if (env.protocol !== "https:" && !isLocalhost) return "serial_unavailable_insecure";
  if (!env.hasWebSerial) return "serial_unavailable_browser";
  return "serial_unavailable";
}

export function isWebSocketAvailable(env: ConnectionModeEnv = detectConnectionModeEnv()): boolean {
  return getAvailableConnectionModes(env).includes("websocket");
}

export function isNativeSerialAvailable(
  env: ConnectionModeEnv = detectConnectionModeEnv(),
): boolean {
  return env.isTauri && env.platform !== "ios" && env.platform !== "android";
}
