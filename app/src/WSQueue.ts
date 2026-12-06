import type { DeviceTransport } from "./TauriWSQueue";

interface JSONMessage {
  [key: string]: unknown;
}

interface QueuedCommand {
  message: JSONMessage;
  resolve: () => void;
  reject: (error: Error) => void;
  timeout?: ReturnType<typeof setTimeout>;
}

interface PendingRequest {
  resolve: (response: JSONMessage) => void;
  reject: (error: Error) => void;
  timeout: ReturnType<typeof setTimeout>;
}

export type WSQueueOptions = {
  maxConcurrent?: number;
  commandTimeout?: number;
  onStatus?: (connected: boolean) => void;
};

const CONNECT_TIMEOUT_MS = 5000;
const PING_TIMEOUT_MS = 3000;
const INITIAL_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10_000;

class WSQueue implements DeviceTransport {
  private ws: WebSocket;
  private url: string;
  private sendQueue: QueuedCommand[] = [];
  private currentId = 1;
  private pendingAcks: Map<number, QueuedCommand> = new Map();
  private pendingRequests: PendingRequest[] = [];
  private pendingPong: ((ok: boolean) => void) | null = null;
  private readonly maxConcurrent: number;
  private readonly commandTimeout: number;
  private readonly onStatus?: (connected: boolean) => void;
  private intentionalClose = false;
  private backoffMs = INITIAL_BACKOFF_MS;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private connectTimer: ReturnType<typeof setTimeout> | null = null;
  private ready: Promise<boolean>;
  private resolveReady: (ok: boolean) => void = () => undefined;
  private readySettled = false;

  constructor(url: string, options: WSQueueOptions = {}) {
    this.url = url;
    this.maxConcurrent = options.maxConcurrent ?? 10;
    this.commandTimeout = options.commandTimeout ?? 5000;
    this.onStatus = options.onStatus;
    this.ready = this.createReady();
    this.ws = this.openSocket();
  }

  private createReady(): Promise<boolean> {
    this.readySettled = false;
    return new Promise((resolve) => {
      this.resolveReady = (ok) => {
        if (this.readySettled) return;
        this.readySettled = true;
        resolve(ok);
      };
    });
  }

  private resetReady() {
    if (!this.readySettled) this.resolveReady(false);
    this.ready = this.createReady();
  }

  private openSocket(): WebSocket {
    const socket = new WebSocket(this.url);
    this.attachSocket(socket);
    return socket;
  }

  private attachSocket(socket: WebSocket) {
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => {
      this.resolveReady(false);
    }, CONNECT_TIMEOUT_MS);

    socket.onopen = () => {
      if (this.connectTimer) clearTimeout(this.connectTimer);
      this.connectTimer = null;
      this.backoffMs = INITIAL_BACKOFF_MS;
      this.resolveReady(true);
      this.onStatus?.(true);
      this.processQueue();
    };

    socket.onmessage = (event) => {
      this.handleMessage(event);
    };

    socket.onerror = (error) => {
      console.error("WebSocket error:", error);
    };

    socket.onclose = () => {
      if (this.connectTimer) clearTimeout(this.connectTimer);
      this.connectTimer = null;
      this.handleDisconnect();
    };
  }

  private handleMessage(event: MessageEvent) {
    try {
      const data = JSON.parse(String(event.data)) as JSONMessage;

      if (data.status === "ok" && data.message === "pong") {
        this.pendingPong?.(true);
        this.pendingPong = null;
        return;
      }

      // setCredentials answers with the device's hostname instead of an ack.
      if (data.status === "ok" && data.hostname !== undefined) {
        this.resolveRequest(data);
        return;
      }

      if (data.status === "ok" && data.ack !== undefined) {
        this.settleAck(Number(data.ack));
        return;
      }

      if (data.status === "ok" && data.pin !== undefined && data.pixelCount !== undefined) {
        this.resolveRequest(data);
        return;
      }

      if (data.status === "error" && data.id !== undefined) {
        this.failAck(Number(data.id), new Error(String(data.error || "Unknown error")));
        return;
      }

      if (data.status === "error") {
        this.rejectRequest(new Error(String(data.error || "Unknown error")));
      }
    } catch (error) {
      console.error("Error parsing WebSocket message:", error);
    }
  }

  private settleAck(id: number) {
    const pending = this.pendingAcks.get(id);
    if (!pending) return;
    if (pending.timeout) clearTimeout(pending.timeout);
    this.pendingAcks.delete(id);
    pending.resolve();
    this.processQueue();
  }

  private failAck(id: number, error: Error) {
    const pending = this.pendingAcks.get(id);
    if (!pending) return;
    if (pending.timeout) clearTimeout(pending.timeout);
    this.pendingAcks.delete(id);
    pending.reject(error);
    this.processQueue();
  }

  private handleDisconnect() {
    this.failAllPending(new Error("WebSocket disconnected"));
    this.onStatus?.(false);

    if (this.intentionalClose) {
      this.resolveReady(false);
      return;
    }

    this.resetReady();
    this.scheduleReconnect();
  }

  private scheduleReconnect() {
    if (this.intentionalClose || this.reconnectTimer != null) return;
    const delay = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, MAX_BACKOFF_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalClose) return;
      this.ws = this.openSocket();
    }, delay);
  }

  private cancelReconnect() {
    if (this.reconnectTimer != null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private failAllPending(error: Error) {
    this.pendingAcks.forEach((pending) => {
      if (pending.timeout) clearTimeout(pending.timeout);
      pending.reject(error);
    });
    this.pendingAcks.clear();
    this.sendQueue.forEach((cmd) => {
      cmd.reject(error);
    });
    this.sendQueue = [];
    this.rejectAllRequests(error);
    if (this.pendingPong) {
      this.pendingPong(false);
      this.pendingPong = null;
    }
  }

  private isOpen() {
    return this.ws.readyState === WebSocket.OPEN;
  }

  public queueSend(msg: JSONMessage): Promise<void> {
    if (!this.isOpen()) {
      return Promise.reject(new Error("WebSocket is not connected"));
    }

    const msgWithId = { ...msg, id: this.currentId++ };
    return new Promise((resolve, reject) => {
      const command: QueuedCommand = { message: msgWithId, resolve, reject };
      if (this.pendingAcks.size < this.maxConcurrent && this.sendQueue.length === 0) {
        this.dispatchCommand(command);
      } else {
        this.sendQueue.push(command);
        this.processQueue();
      }
    });
  }

  public request(msg: JSONMessage): Promise<JSONMessage> {
    if (!this.isOpen()) {
      return Promise.reject(new Error("WebSocket is not connected"));
    }

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        const index = this.pendingRequests.findIndex((request) => request.resolve === resolve);
        if (index !== -1) this.pendingRequests.splice(index, 1);
        reject(
          new Error(
            `Request ${String(msg.cmd || "unknown")} timed out after ${this.commandTimeout}ms`,
          ),
        );
      }, this.commandTimeout);

      this.pendingRequests.push({ resolve, reject, timeout });
      try {
        this.ws.send(JSON.stringify(msg));
      } catch (error) {
        const pending = this.pendingRequests.pop();
        if (pending) clearTimeout(pending.timeout);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private dispatchCommand(command: QueuedCommand) {
    const msgId = Number(command.message.id);
    const timeout = setTimeout(() => {
      const pending = this.pendingAcks.get(msgId);
      if (pending) {
        this.pendingAcks.delete(msgId);
        pending.reject(
          new Error(
            `Command ${msgId} (${String(command.message.cmd)}) timed out after ${this.commandTimeout}ms`,
          ),
        );
        this.processQueue();
      }
    }, this.commandTimeout);

    command.timeout = timeout;
    this.pendingAcks.set(msgId, command);

    try {
      this.ws.send(JSON.stringify(command.message));
    } catch (error) {
      this.failAck(msgId, error instanceof Error ? error : new Error(String(error)));
    }
  }

  private resolveRequest(data: JSONMessage) {
    const pending = this.pendingRequests.shift();
    if (!pending) return;
    clearTimeout(pending.timeout);
    pending.resolve(data);
  }

  private rejectRequest(error: Error) {
    const pending = this.pendingRequests.shift();
    if (!pending) return;
    clearTimeout(pending.timeout);
    pending.reject(error);
  }

  private rejectAllRequests(error: Error) {
    this.pendingRequests.forEach((pending) => {
      clearTimeout(pending.timeout);
      pending.reject(error);
    });
    this.pendingRequests = [];
  }

  private processQueue() {
    while (
      this.isOpen() &&
      this.sendQueue.length > 0 &&
      this.pendingAcks.size < this.maxConcurrent
    ) {
      const queuedCmd = this.sendQueue.shift();
      if (!queuedCmd) break;
      this.dispatchCommand(queuedCmd);
    }
  }

  public getStats() {
    return {
      connected: this.isOpen(),
      queued: this.sendQueue.length,
      pending: this.pendingAcks.size,
      total: this.sendQueue.length + this.pendingAcks.size,
      maxConcurrent: this.maxConcurrent,
    };
  }

  public async flush(): Promise<void> {
    while (this.sendQueue.length > 0 || this.pendingAcks.size > 0) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  public clearQueue() {
    this.sendQueue.forEach((cmd) => {
      cmd.reject(new Error("Queue cleared"));
    });
    this.sendQueue = [];
  }

  public isConnected(): boolean {
    return this.isOpen();
  }

  public async updateUrl(newUrl: string): Promise<boolean> {
    this.cancelReconnect();
    this.intentionalClose = false;
    this.failAllPending(new Error("Connection URL changed"));
    this.detachSocket();
    this.url = newUrl;
    this.backoffMs = INITIAL_BACKOFF_MS;
    this.resetReady();
    this.ws = this.openSocket();
    return this.ready;
  }

  private detachSocket() {
    this.ws.onopen = null;
    this.ws.onmessage = null;
    this.ws.onerror = null;
    this.ws.onclose = null;
    if (this.connectTimer) {
      clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
    this.ws.close();
  }

  public async ping(): Promise<boolean> {
    const opened = await this.ready;
    if (!opened || !this.isOpen()) return false;

    return new Promise((resolve) => {
      const pingTimeout = setTimeout(() => {
        this.pendingPong = null;
        resolve(false);
      }, PING_TIMEOUT_MS);

      this.pendingPong = (ok) => {
        clearTimeout(pingTimeout);
        resolve(ok);
      };

      try {
        this.ws.send("ping");
      } catch (error) {
        clearTimeout(pingTimeout);
        this.pendingPong = null;
        console.error("Failed to send ping:", error);
        resolve(false);
      }
    });
  }

  public getUrl(): string {
    return this.url;
  }

  public close() {
    this.intentionalClose = true;
    this.cancelReconnect();
    this.failAllPending(new Error("WebSocket disconnected"));
    this.resolveReady(false);
    this.onStatus?.(false);
    this.detachSocket();
  }
}

export default WSQueue;
