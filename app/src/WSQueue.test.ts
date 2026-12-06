import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WSQueue from "./WSQueue";

class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  static instances: MockWebSocket[] = [];
  static latest: MockWebSocket | undefined;

  readyState = MockWebSocket.CONNECTING;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: (() => void) | null = null;
  send = vi.fn();
  url: string;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.latest = this;
    MockWebSocket.instances.push(this);
  }

  open() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }

  reply(payload: Record<string, unknown> | string) {
    const data = typeof payload === "string" ? payload : JSON.stringify(payload);
    this.onmessage?.({ data } as MessageEvent);
  }
}

describe("WSQueue", () => {
  const queues: WSQueue[] = [];

  function createQueue(url = "ws://device/ws", options?: ConstructorParameters<typeof WSQueue>[1]) {
    const queue = new WSQueue(url, options);
    queues.push(queue);
    return queue;
  }

  beforeEach(() => {
    MockWebSocket.instances = [];
    MockWebSocket.latest = undefined;
    vi.stubGlobal("WebSocket", MockWebSocket);
  });

  afterEach(() => {
    queues.splice(0).forEach((queue) => {
      queue.close();
    });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  function openLatest() {
    const socket = MockWebSocket.latest;
    if (!socket) throw new Error("No WebSocket was constructed");
    socket.open();
    return socket;
  }

  it("resolves a strip-config response that has no ACK", async () => {
    const queue = createQueue();
    const socket = openLatest();

    const response = queue.request({ cmd: "getStripConfig" });

    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ cmd: "getStripConfig" }));
    socket.reply({
      status: "ok",
      pin: 2,
      pixelCount: 64,
      colorOrder: "GRB",
    });

    await expect(response).resolves.toMatchObject({
      pin: 2,
      pixelCount: 64,
      colorOrder: "GRB",
    });
  });

  it("resolves a setCredentials request by the hostname in the reply", async () => {
    const queue = createQueue();
    const socket = openLatest();

    const response = queue.request({ cmd: "setCredentials", ssid: "Home", password: "secret123" });
    socket.reply({ status: "ok", ssid: "Home", hostname: "neopixels-1234" });

    await expect(response).resolves.toEqual({
      status: "ok",
      ssid: "Home",
      hostname: "neopixels-1234",
    });
  });

  it("rejects queueSend and request while the socket is not open", async () => {
    const queue = createQueue();

    await expect(queue.queueSend({ cmd: "show" })).rejects.toThrow("WebSocket is not connected");
    await expect(queue.request({ cmd: "getStripConfig" })).rejects.toThrow(
      "WebSocket is not connected",
    );
  });

  it("sends an ACK'd command then drains a queued command", async () => {
    const queue = createQueue("ws://device/ws", { maxConcurrent: 1 });
    const socket = openLatest();

    const first = queue.queueSend({ cmd: "clear" });
    const second = queue.queueSend({ cmd: "show" });

    expect(socket.send).toHaveBeenCalledTimes(1);
    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ cmd: "clear", id: 1 }));

    socket.reply({ status: "ok", ack: 1 });
    await first;

    expect(socket.send).toHaveBeenCalledTimes(2);
    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ cmd: "show", id: 2 }));

    socket.reply({ status: "ok", ack: 2 });
    await second;
  });

  it("rejects a command that times out", async () => {
    vi.useFakeTimers();
    const queue = createQueue("ws://device/ws", { commandTimeout: 5000 });
    const socket = openLatest();

    const send = queue.queueSend({ cmd: "show" });
    const assertion = expect(send).rejects.toThrow("timed out after 5000ms");
    expect(socket.send).toHaveBeenCalledOnce();

    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
    queue.close();
  });

  it("waits for the socket to open before pinging", async () => {
    const queue = createQueue();
    const ping = queue.ping();

    const socket = openLatest();
    await vi.waitFor(() => {
      expect(socket.send).toHaveBeenCalledWith("ping");
    });
    socket.reply({ status: "ok", message: "pong" });

    await expect(ping).resolves.toBe(true);
    queue.close();
  });

  it("rejects in-flight and queued commands on disconnect and does not replay them", async () => {
    vi.useFakeTimers();
    const queue = createQueue("ws://device/ws", { maxConcurrent: 1 });
    const socket = openLatest();

    const inFlight = queue.queueSend({ cmd: "clear" });
    const queued = queue.queueSend({ cmd: "show" });
    expect(socket.send).toHaveBeenCalledTimes(1);

    socket.close();

    await expect(inFlight).rejects.toThrow("WebSocket disconnected");
    await expect(queued).rejects.toThrow("WebSocket disconnected");

    await vi.advanceTimersByTimeAsync(500);
    const reopened = MockWebSocket.latest;
    expect(MockWebSocket.instances).toHaveLength(2);
    reopened?.open();
    expect(reopened?.send).not.toHaveBeenCalled();
    queue.close();
  });

  it("opens a new socket after backoff", async () => {
    vi.useFakeTimers();
    const onStatus = vi.fn();
    const queue = createQueue("ws://device/ws", { onStatus });
    const socket = openLatest();
    expect(onStatus).toHaveBeenCalledWith(true);

    socket.close();
    expect(onStatus).toHaveBeenCalledWith(false);
    expect(MockWebSocket.instances).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(499);
    expect(MockWebSocket.instances).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(2);

    openLatest();
    expect(onStatus).toHaveBeenLastCalledWith(true);
    await queue.close();
  });

  it("does not reconnect after close()", async () => {
    vi.useFakeTimers();
    const queue = createQueue();
    openLatest();

    queue.close();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(MockWebSocket.instances).toHaveLength(1);
  });

  it("rejects a command when firmware returns an error with an id", async () => {
    const queue = createQueue();
    const socket = openLatest();

    const send = queue.queueSend({ cmd: "show" });
    socket.reply({ status: "error", id: 1, error: "led_failed" });

    await expect(send).rejects.toThrow("led_failed");
  });

  it("rejects a request when firmware returns an error without an id", async () => {
    const queue = createQueue();
    const socket = openLatest();

    const response = queue.request({ cmd: "getStripConfig" });
    socket.reply({ status: "error", error: "invalid_config" });

    await expect(response).rejects.toThrow("invalid_config");
  });

  it("rejects a request that times out", async () => {
    vi.useFakeTimers();
    const queue = createQueue("ws://device/ws", { commandTimeout: 5000 });
    openLatest();

    const response = queue.request({ cmd: "getStripConfig" });
    const assertion = expect(response).rejects.toThrow("timed out after 5000ms");

    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });

  it("drains the next queued command after a firmware error", async () => {
    const queue = createQueue("ws://device/ws", { maxConcurrent: 1 });
    const socket = openLatest();

    const first = queue.queueSend({ cmd: "clear" });
    const second = queue.queueSend({ cmd: "show" });
    expect(socket.send).toHaveBeenCalledTimes(1);

    socket.reply({ status: "error", id: 1, error: "busy" });
    await expect(first).rejects.toThrow("busy");

    expect(socket.send).toHaveBeenCalledTimes(2);
    socket.reply({ status: "ok", ack: 2 });
    await second;
  });

  it("reports pending and queued command counts", async () => {
    const queue = createQueue("ws://device/ws", { maxConcurrent: 1 });
    const socket = openLatest();

    const first = queue.queueSend({ cmd: "clear" });
    const second = queue.queueSend({ cmd: "show" });

    expect(queue.getStats()).toMatchObject({
      connected: true,
      pending: 1,
      queued: 1,
      total: 2,
    });

    socket.reply({ status: "ok", ack: 1 });
    await first;
    socket.reply({ status: "ok", ack: 2 });
    await second;
  });

  it("ignores invalid JSON without settling a pending command", async () => {
    const queue = createQueue();
    const socket = openLatest();

    const send = queue.queueSend({ cmd: "show" });
    socket.reply("not-json");
    expect(queue.getStats().pending).toBe(1);

    socket.reply({ status: "ok", ack: 1 });
    await send;
  });

  it("returns false when ping times out", async () => {
    vi.useFakeTimers();
    const queue = createQueue();
    const socket = openLatest();

    const ping = queue.ping();
    await Promise.resolve();
    expect(socket.send).toHaveBeenCalledWith("ping");

    const assertion = expect(ping).resolves.toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    await assertion;
  });

  it("returns false when the socket never opens", async () => {
    vi.useFakeTimers();
    const queue = createQueue();

    const ping = queue.ping();
    const assertion = expect(ping).resolves.toBe(false);
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });

  it("rejects in-flight commands when close() is called", async () => {
    const queue = createQueue();
    openLatest();

    const send = queue.queueSend({ cmd: "show" });
    queue.close();

    await expect(send).rejects.toThrow("WebSocket disconnected");
    expect(queue.isConnected()).toBe(false);
  });

  it("switches to a new URL without replaying pending commands", async () => {
    const queue = createQueue("ws://old/ws");
    const first = openLatest();

    const send = queue.queueSend({ cmd: "clear" });
    const switched = queue.updateUrl("ws://new/ws");

    await expect(send).rejects.toThrow("Connection URL changed");
    expect(MockWebSocket.instances).toHaveLength(2);
    expect(MockWebSocket.latest?.url).toBe("ws://new/ws");
    expect(first.send).toHaveBeenCalledTimes(1);

    openLatest();
    await expect(switched).resolves.toBe(true);
    expect(queue.getUrl()).toBe("ws://new/ws");
    expect(MockWebSocket.latest?.send).not.toHaveBeenCalled();
  });

  it("doubles reconnect backoff after a second drop before open", async () => {
    vi.useFakeTimers();
    createQueue();
    MockWebSocket.latest?.close();

    await vi.advanceTimersByTimeAsync(500);
    expect(MockWebSocket.instances).toHaveLength(2);
    MockWebSocket.latest?.close();

    await vi.advanceTimersByTimeAsync(999);
    expect(MockWebSocket.instances).toHaveLength(2);

    await vi.advanceTimersByTimeAsync(1);
    expect(MockWebSocket.instances).toHaveLength(3);
  });
});
