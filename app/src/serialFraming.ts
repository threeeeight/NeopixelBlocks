export const SERIAL_BAUD = 115200;
export const SERIAL_REPLY_TIMEOUT_MS = 5000;
export const SERIAL_LED_ERROR_WINDOW_MS = 80;
export const SERIAL_PING_TIMEOUT_MS = 2000;
export const SERIAL_PING_ATTEMPTS = 10;

const IMMEDIATE_REPLY_COMMANDS = new Set([
  "saveJS",
  "getStripConfig",
  "setStripConfig",
  "ping",
  "getPixelCount",
  "getCredentials",
]);

export function commandExpectsImmediateReply(cmd: unknown): boolean {
  return typeof cmd === "string" && IMMEDIATE_REPLY_COMMANDS.has(cmd);
}

export function takeJsonLine(
  buffer: string,
): { value: Record<string, unknown>; rest: string } | null {
  const newline = buffer.search(/\r?\n/);
  if (newline === -1) return null;

  const line = buffer.slice(0, newline).trim();
  const rest = buffer.slice(newline).replace(/^\r?\n/, "");
  if (!line) return takeJsonLine(rest);

  try {
    return { value: JSON.parse(line) as Record<string, unknown>, rest };
  } catch {
    return takeJsonLine(rest);
  }
}

export function assertOkResponse(response: Record<string, unknown>) {
  if (response.status === "error") {
    throw new Error(typeof response.error === "string" ? response.error : "Serial command failed");
  }
  if (response.status !== "ok") {
    throw new Error("Unexpected serial reply");
  }
}
