import {
  commandExpectsImmediateReply,
  SERIAL_BAUD,
  SERIAL_LED_ERROR_WINDOW_MS,
  SERIAL_PING_ATTEMPTS,
  SERIAL_PING_TIMEOUT_MS,
  SERIAL_REPLY_TIMEOUT_MS,
  takeJsonLine,
} from "./serialFraming";
import type { DeviceTransport } from "./TauriWSQueue";

type Pending =
  | {
      kind: "request";
      resolve: (value: Record<string, unknown>) => void;
      reject: (error: Error) => void;
      timeout: number;
    }
  | {
      kind: "led";
      resolve: () => void;
      reject: (error: Error) => void;
      timeout: number;
    };

export default class SerialQueue implements DeviceTransport {
  private readonly port: SerialPort;
  private readonly ready: Promise<void>;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private buffer = "";
  private pending: Pending | null = null;
  private currentId = 1;
  private closed = false;

  constructor(port: SerialPort) {
    this.port = port;
    this.ready = this.open();
  }

  private async open() {
    if (!this.port.readable || !this.port.writable) {
      await this.port.open({ baudRate: SERIAL_BAUD });
    }
    await this.releaseResetLines();
    const writer = this.port.writable?.getWriter();
    const reader = this.port.readable?.getReader();
    if (!writer || !reader) {
      throw new Error("Serial port is not readable and writable");
    }
    this.writer = writer;
    this.reader = reader;
    void this.runReadLoop();
  }

  private async releaseResetLines() {
    if (typeof this.port.setSignals !== "function") return;
    try {
      await this.port.setSignals({ dataTerminalReady: false, requestToSend: false });
    } catch {
      // Some adapters do not support signal control.
    }
  }

  public async updateUrl(): Promise<boolean> {
    return this.ping();
  }

  public async queueSend(message: Record<string, unknown>): Promise<void> {
    await this.ready;
    const payload: Record<string, unknown> = { ...message, id: message.id ?? this.currentId++ };
    if (commandExpectsImmediateReply(payload.cmd)) {
      await this.request(payload);
      return;
    }
    await this.sendLedCommand(payload);
  }

  public async request(
    message: Record<string, unknown>,
    timeoutMs = SERIAL_REPLY_TIMEOUT_MS,
  ): Promise<Record<string, unknown>> {
    await this.ready;
    return new Promise((resolve, reject) => {
      this.pending = {
        kind: "request",
        resolve,
        reject,
        timeout: window.setTimeout(() => {
          if (this.pending?.kind === "request") {
            this.pending = null;
            reject(new Error(`Serial request timed out after ${timeoutMs}ms`));
          }
        }, timeoutMs),
      };
      this.write(message).catch((error) => {
        this.clearPending(error instanceof Error ? error : new Error(String(error)));
      });
    });
  }

  public async ping(): Promise<boolean> {
    try {
      await this.ready;
    } catch (error) {
      console.warn("Serial ping failed:", error);
      return false;
    }
    for (let attempt = 0; attempt < SERIAL_PING_ATTEMPTS; attempt++) {
      try {
        const response = await this.request({ cmd: "ping" }, SERIAL_PING_TIMEOUT_MS);
        if (response.status === "ok") return true;
      } catch (error) {
        console.warn("Serial ping failed:", error);
      }
    }
    return false;
  }

  public async close(): Promise<void> {
    this.closed = true;
    this.clearPending(new Error("Serial port closed"));
    this.reader?.releaseLock();
    this.writer?.releaseLock();
    this.reader = null;
    this.writer = null;
    await this.port.close().catch(() => undefined);
  }

  private async sendLedCommand(message: Record<string, unknown>): Promise<void> {
    return new Promise((resolve, reject) => {
      this.pending = {
        kind: "led",
        resolve,
        reject,
        timeout: window.setTimeout(() => {
          if (this.pending?.kind === "led") {
            this.pending = null;
            resolve();
          }
        }, SERIAL_LED_ERROR_WINDOW_MS),
      };
      this.write(message).catch((error) => {
        this.clearPending(error instanceof Error ? error : new Error(String(error)));
      });
    });
  }

  private async write(message: Record<string, unknown>) {
    if (!this.writer) throw new Error("Serial port is not connected");
    await this.writer.write(new TextEncoder().encode(`${JSON.stringify(message)}\n`));
  }

  private async runReadLoop() {
    const decoder = new TextDecoder();
    try {
      while (!this.closed && this.reader) {
        const result = await this.reader.read();
        if (result.done) break;
        this.buffer += decoder.decode(result.value, { stream: true });
        let parsed = takeJsonLine(this.buffer);
        while (parsed) {
          this.buffer = parsed.rest;
          this.handleMessage(parsed.value);
          parsed = takeJsonLine(this.buffer);
        }
      }
    } catch (error) {
      this.clearPending(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private handleMessage(data: Record<string, unknown>) {
    const pending = this.pending;
    if (!pending) return;

    if (data.status === "error") {
      this.clearPending(
        new Error(typeof data.error === "string" ? data.error : "Serial command failed"),
      );
      return;
    }

    if (data.status !== "ok") return;

    if (pending.kind === "request") {
      window.clearTimeout(pending.timeout);
      this.pending = null;
      pending.resolve(data);
      return;
    }

    window.clearTimeout(pending.timeout);
    this.pending = null;
    pending.resolve();
  }

  private clearPending(error: Error) {
    const pending = this.pending;
    if (!pending) return;
    window.clearTimeout(pending.timeout);
    this.pending = null;
    pending.reject(error);
  }
}
