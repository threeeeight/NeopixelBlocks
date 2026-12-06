import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DeviceWifiSettings from "./DeviceWifiSettings";

const store = vi.hoisted(() => ({ applyDeviceWifi: vi.fn() }));

vi.mock("../stores/app", () => ({
  default: (selector: (state: typeof store) => unknown) => selector(store),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
  }),
}));

function fill(ssid: string, password: string) {
  fireEvent.change(screen.getByLabelText("wifi_ssid"), { target: { value: ssid } });
  fireEvent.change(screen.getByLabelText("wifi_password"), { target: { value: password } });
  fireEvent.click(screen.getByRole("button", { name: "save_wifi_to_device" }));
}

describe("DeviceWifiSettings", () => {
  afterEach(() => {
    cleanup();
    store.applyDeviceWifi.mockReset();
  });

  it("disables saving until a network name is entered", () => {
    render(<DeviceWifiSettings />);
    expect(screen.getByRole("button", { name: "save_wifi_to_device" })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("sends the credentials and shows where the controller will be reachable", async () => {
    store.applyDeviceWifi.mockResolvedValue({ ok: true, hostname: "neopixels-1234" });
    render(<DeviceWifiSettings />);

    fill(" Home ", "secret123");

    expect(store.applyDeviceWifi).toHaveBeenCalledWith("Home", "secret123");
    await waitFor(() =>
      expect(
        screen.getByText('wifi_saved {"ssid":"Home","url":"http://neopixels-1234.local/"}'),
      ).toBeTruthy(),
    );
    expect(screen.getByLabelText("wifi_password")).toHaveProperty("value", "");
  });

  it("shows validation and connection errors", async () => {
    store.applyDeviceWifi.mockResolvedValue({ ok: false, error: "wifi_invalid_password" });
    render(<DeviceWifiSettings />);

    fill("Home", "short");

    await waitFor(() => expect(screen.getByText("wifi_invalid_password")).toBeTruthy());
  });
});
