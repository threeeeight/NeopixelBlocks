import { describe, expect, it } from "vitest";
import { getAvailableConnectionModes, isNativeSerialAvailable } from "./connectionModes";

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
