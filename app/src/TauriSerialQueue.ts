import { commandExpectsImmediateReply } from "./serialFraming";
import type { DeviceTransport } from "./TauriWSQueue";

type TauriInvoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  return (tauriInvoke as TauriInvoke)<T>(command, args);
}

export default class TauriSerialQueue implements DeviceTransport {
  private readonly path: string;
  private readonly connecting: Promise<boolean>;
  private currentId = 1;

  constructor(path: string) {
    this.path = path;
    this.connecting = this.connect(path);
  }

  private withId(message: Record<string, unknown>): Record<string, unknown> {
    return { ...message, id: message.id ?? this.currentId++ };
  }

  private async connect(path: string): Promise<boolean> {
    try {
      await invoke<void>("serial_connect", { path });
      return true;
    } catch (error) {
      console.error("Native serial connection failed:", error);
      return false;
    }
  }

  public async updateUrl(): Promise<boolean> {
    return this.connecting;
  }

  public async queueSend(message: Record<string, unknown>): Promise<void> {
    if (!(await this.connecting)) {
      throw new Error(`Serial is not connected to ${this.path}`);
    }
    if (commandExpectsImmediateReply(message.cmd)) {
      await invoke<Record<string, unknown>>("serial_request", { payload: this.withId(message) });
      return;
    }
    await invoke<void>("serial_send", { payload: this.withId(message) });
  }

  public async request(message: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!(await this.connecting)) {
      throw new Error(`Serial is not connected to ${this.path}`);
    }
    return invoke<Record<string, unknown>>("serial_request", { payload: this.withId(message) });
  }

  public async ping(): Promise<boolean> {
    if (!(await this.connecting)) return false;
    try {
      return await invoke<boolean>("serial_ping");
    } catch (error) {
      console.warn("Native serial ping failed:", error);
      return false;
    }
  }

  public async close(): Promise<void> {
    await invoke<void>("serial_disconnect");
  }
}
