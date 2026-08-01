import { afterEach, describe, expect, it, vi } from "vitest";
import WSQueue from "./WSQueue";

class MockWebSocket {
  static OPEN = 1;
  static latest: MockWebSocket | undefined;

  readyState = MockWebSocket.OPEN;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  onclose: (() => void) | null = null;
  send = vi.fn();

  constructor(_url: string) {
    MockWebSocket.latest = this;
  }

  close() {
    this.onclose?.();
  }

  reply(payload: Record<string, unknown>) {
    this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent);
  }
}

describe("WSQueue requests", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("resolves a strip-config response that has no ACK", async () => {
    vi.stubGlobal("WebSocket", MockWebSocket);
    vi.stubGlobal("requestAnimationFrame", vi.fn());
    const queue = new WSQueue("ws://device/ws");

    const response = queue.request({ cmd: "getStripConfig" });

    expect(MockWebSocket.latest?.send).toHaveBeenCalledWith(
      JSON.stringify({ cmd: "getStripConfig" }),
    );
    MockWebSocket.latest?.reply({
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
});
