import { describe, expect, it } from "vitest";
import { servedFromDeviceHost } from "./deviceHost";

describe("servedFromDeviceHost", () => {
  it("returns the page host in the device build", () => {
    expect(servedFromDeviceHost(true, "192.168.4.1")).toBe("192.168.4.1");
    expect(servedFromDeviceHost("true", "neopixel.local:80")).toBe("neopixel.local:80");
  });

  it("returns null outside the device build", () => {
    expect(servedFromDeviceHost(undefined, "neopixel-blocks.cc")).toBeNull();
    expect(servedFromDeviceHost(false, "localhost:5173")).toBeNull();
  });

  it("returns null without a host", () => {
    expect(servedFromDeviceHost(true, "")).toBeNull();
  });
});
