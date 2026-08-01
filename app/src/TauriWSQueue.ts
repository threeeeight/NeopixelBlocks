import { isTauri } from "./utils/isTauri";

export interface DeviceTransport {
  updateUrl(newUrl: string): Promise<boolean>;
  queueSend(message: Record<string, unknown>): Promise<void> | void;
  request(message: Record<string, unknown>): Promise<Record<string, unknown>>;
  ping(): Promise<boolean>;
  close(): Promise<void> | void;
}

interface TauriInvoke {
  <T>(command: string, args?: Record<string, unknown>): Promise<T>;
}

async function invoke<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  return (tauriInvoke as TauriInvoke)<T>(command, args);
}

export class TauriWSQueue implements DeviceTransport {
  private url: string;
  private connecting: Promise<boolean>;

  constructor(url: string) {
    this.url = url;
    this.connecting = this.connect(url);
  }

  private async connect(url: string): Promise<boolean> {
    try {
      await invoke<void>("ws_connect", { url });
      return true;
    } catch (error) {
      console.error("Native WebSocket connection failed:", error);
      return false;
    }
  }

  private async ensureConnected(): Promise<boolean> {
    return this.connecting;
  }

  public async updateUrl(newUrl: string): Promise<boolean> {
    this.url = newUrl;
    this.connecting = this.connect(newUrl);
    return this.connecting;
  }

  public async queueSend(message: Record<string, unknown>): Promise<void> {
    if (!(await this.ensureConnected())) {
      throw new Error(`WebSocket is not connected to ${this.url}`);
    }
    await invoke<void>("ws_send", { payload: message });
  }

  public async request(message: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!(await this.ensureConnected())) {
      throw new Error(`WebSocket is not connected to ${this.url}`);
    }
    return invoke<Record<string, unknown>>("ws_request", { payload: message });
  }

  public async ping(): Promise<boolean> {
    if (!(await this.ensureConnected())) {
      return false;
    }
    try {
      return await invoke<boolean>("ws_ping");
    } catch (error) {
      console.warn("Native WebSocket ping failed:", error);
      return false;
    }
  }

  public async close(): Promise<void> {
    await invoke<void>("ws_disconnect");
  }
}

export function shouldUseNativeTransport(): boolean {
  return isTauri();
}
