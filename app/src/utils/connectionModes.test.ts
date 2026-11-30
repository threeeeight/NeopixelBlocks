import { describe, expect, it } from "vitest";
import {
  type ConnectionModeEnv,
  getAvailableConnectionModes,
  isNativeSerialAvailable,
  serialUnavailableReason,
} from "./connectionModes";

const web = (overrides: Partial<ConnectionModeEnv>): ConnectionModeEnv => ({
  isTauri: false,
  platform: "other",
  protocol: "https:",
  hostname: "neopixel-blocks.cc",
  hasWebSerial: false,
  ...overrides,
});

describe("getAvailableConnectionModes", () => {
  it("offers both transports in Tauri desktop", () => {
    expect(
      getAvailableConnectionModes({
        isTauri: true,
        platform: "other",
        protocol: "https:",
        hostname: "tauri.localhost",
        hasWebSerial: false,
      }),
    ).toEqual(["websocket", "serial"]);
  });

  it("hides serial on mobile Tauri", () => {
    expect(
      getAvailableConnectionModes({
        isTauri: true,
        platform: "ios",
        protocol: "https:",
        hostname: "tauri.localhost",
        hasWebSerial: false,
      }),
    ).toEqual(["websocket"]);
  });

  it("offers serial only on an HTTPS website with Web Serial", () => {
    expect(
      getAvailableConnectionModes({
        isTauri: false,
        platform: "other",
        protocol: "https:",
        hostname: "neopixel-blocks.cc",
        hasWebSerial: true,
      }),
    ).toEqual(["serial"]);
  });

  it("offers websocket only on an HTTP website", () => {
    expect(
      getAvailableConnectionModes({
        isTauri: false,
        platform: "other",
        protocol: "http:",
        hostname: "neopixel-blocks.cc",
        hasWebSerial: false,
      }),
    ).toEqual(["websocket"]);
  });

  it("offers both on localhost when Web Serial exists", () => {
    expect(
      getAvailableConnectionModes({
        isTauri: false,
        platform: "other",
        protocol: "http:",
        hostname: "localhost",
        hasWebSerial: true,
      }),
    ).toEqual(["websocket", "serial"]);
  });
});

describe("isNativeSerialAvailable", () => {
  it("is true only for desktop Tauri", () => {
    expect(
      isNativeSerialAvailable({
        isTauri: true,
        platform: "other",
        protocol: "https:",
        hostname: "tauri.localhost",
        hasWebSerial: false,
      }),
    ).toBe(true);
    expect(
      isNativeSerialAvailable({
        isTauri: false,
        platform: "other",
        protocol: "https:",
        hostname: "localhost",
        hasWebSerial: true,
      }),
    ).toBe(false);
  });
});

describe("HTTPS without Web Serial", () => {
  it("offers nothing, because local ws:// is blocked as mixed content", () => {
    expect(getAvailableConnectionModes(web({ hasWebSerial: false }))).toEqual([]);
  });
});

describe("serialUnavailableReason", () => {
  it("asks for https on an insecure http page", () => {
    expect(serialUnavailableReason(web({ protocol: "http:" }))).toBe("serial_unavailable_insecure");
  });

  it("blames the browser on https without Web Serial", () => {
    expect(serialUnavailableReason(web({}))).toBe("serial_unavailable_browser");
  });

  it("blames the browser on localhost without Web Serial", () => {
    expect(serialUnavailableReason(web({ protocol: "http:", hostname: "localhost" }))).toBe(
      "serial_unavailable_browser",
    );
  });

  it("uses the generic text in the Tauri app", () => {
    expect(serialUnavailableReason(web({ isTauri: true, platform: "ios" }))).toBe(
      "serial_unavailable",
    );
  });
});
