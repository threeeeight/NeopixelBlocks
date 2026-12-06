import { describe, expect, it } from "vitest";
import { deviceUrlForHostname, validateWifiCredentials } from "./wifiCredentials";

describe("validateWifiCredentials", () => {
  it("accepts WPA2 passwords of 8 to 63 characters and open networks", () => {
    expect(validateWifiCredentials("Home", "12345678")).toBeNull();
    expect(validateWifiCredentials("Home", "x".repeat(63))).toBeNull();
    expect(validateWifiCredentials("Cafe", "")).toBeNull();
  });

  it("rejects a missing or too long network name", () => {
    expect(validateWifiCredentials("", "12345678")).toBe("wifi_invalid_ssid");
    expect(validateWifiCredentials("x".repeat(33), "12345678")).toBe("wifi_invalid_ssid");
  });

  it("rejects passwords WPA2 does not allow", () => {
    expect(validateWifiCredentials("Home", "1234567")).toBe("wifi_invalid_password");
    expect(validateWifiCredentials("Home", "x".repeat(64))).toBe("wifi_invalid_password");
  });
});

describe("deviceUrlForHostname", () => {
  it("builds the mDNS URL", () => {
    expect(deviceUrlForHostname("neopixels-1234")).toBe("http://neopixels-1234.local/");
  });
});
