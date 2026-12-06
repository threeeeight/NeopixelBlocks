import { describe, expect, it, vi } from "vitest";
import SerialQueue from "./SerialQueue";

function createMockPort(chunks: Uint8Array[]) {
  const written: Uint8Array[] = [];
  let index = 0;
  let writtenNotify: (() => void) | null = null;

  const port = {
    readable: {
      getReader: () => ({
        read: async () => {
          if (written.length === 0) {
            await new Promise<void>((resolve) => {
              writtenNotify = resolve;
            });
          }
          if (index >= chunks.length) {
            await new Promise(() => undefined);
            return { value: undefined, done: true };
          }
          const value = chunks[index];
          index += 1;
          return { value, done: false };
        },
        releaseLock: vi.fn(),
      }),
    },
    writable: {
      getWriter: () => ({
        write: async (value: Uint8Array) => {
          written.push(value);
          writtenNotify?.();
          writtenNotify = null;
        },
        releaseLock: vi.fn(),
      }),
    },
    open: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  } as unknown as SerialPort;

  return { port, written };
}

describe("SerialQueue", () => {
  it("writes newline JSON and accepts an ok reply", async () => {
    const encoder = new TextEncoder();
    const { port, written } = createMockPort([encoder.encode('{"status":"ok","ack":1}\n')]);
    const queue = new SerialQueue(port);

    await queue.request({ cmd: "saveJS", code: "show();", id: 1 });

    expect(new TextDecoder().decode(written[0])).toBe('{"cmd":"saveJS","code":"show();","id":1}\n');
    await queue.close();
  });

  it("skips non-JSON serial noise before the reply", async () => {
    const encoder = new TextEncoder();
    const { port } = createMockPort([
      encoder.encode("ets Jul 29 2019\n"),
      encoder.encode('{"status":"ok","ack":1}\n'),
    ]);
    const queue = new SerialQueue(port);

    await expect(queue.request({ cmd: "saveJS", code: "show();", id: 1 })).resolves.toMatchObject({
      status: "ok",
    });
    await queue.close();
  });

  it("rejects firmware errors", async () => {
    const encoder = new TextEncoder();
    const { port } = createMockPort([encoder.encode('{"status":"error","error":"save_failed"}\n')]);
    const queue = new SerialQueue(port);

    await expect(queue.request({ cmd: "saveJS", code: "", id: 1 })).rejects.toThrow("save_failed");
    await queue.close();
  });

  it("retries ping until the firmware replies after boot noise", async () => {
    const encoder = new TextEncoder();
    const { port } = createMockPort([
      encoder.encode("Starting NeopixelCommander\n"),
      encoder.encode('{"status":"ok","message":"pong"}\n'),
    ]);
    const queue = new SerialQueue(port);

    await expect(queue.ping()).resolves.toBe(true);
    await queue.close();
  });

  it("routes reply-expecting commands through request and assigns an id", async () => {
    const encoder = new TextEncoder();
    const { port, written } = createMockPort([encoder.encode('{"status":"ok","ack":1}\n')]);
    const queue = new SerialQueue(port);

    await queue.queueSend({ cmd: "saveJS", code: "show();" });

    expect(JSON.parse(new TextDecoder().decode(written[0]))).toEqual({
      cmd: "saveJS",
      code: "show();",
      id: 1,
    });
    await queue.close();
  });

  it("rejects queueSend when a reply-expecting command fails", async () => {
    const encoder = new TextEncoder();
    const { port } = createMockPort([
      encoder.encode('{"status":"error","error":"save_failed","ack":1}\n'),
    ]);
    const queue = new SerialQueue(port);

    await expect(queue.queueSend({ cmd: "saveJS", code: "" })).rejects.toThrow("save_failed");
    await queue.close();
  });

  it("treats LED commands as success when no error arrives", async () => {
    vi.useFakeTimers();
    const { port, written } = createMockPort([]);
    const queue = new SerialQueue(port);

    const send = queue.queueSend({ cmd: "setPixelColor", index: 0, r: 1, g: 2, b: 3 });
    await vi.advanceTimersByTimeAsync(80);
    await send;

    expect(new TextDecoder().decode(written[0])).toContain("setPixelColor");
    await queue.close();
    vi.useRealTimers();
  });
});
