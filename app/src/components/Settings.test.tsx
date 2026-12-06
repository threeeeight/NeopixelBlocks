import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Settings from "./Settings";

const mocks = vi.hoisted(() => {
  const storage = {
    getItem: vi.fn(),
    setItem: vi.fn(),
  };
  const i18n = {
    language: "de",
    changeLanguage: vi.fn(),
  };
  const store = {
    ip: "",
    setIp: vi.fn(),
    reconnect: vi.fn(),
    connectionStatus: "connected" as const,
    connectionType: "websocket" as "websocket" | "serial",
    serialPort: null as string | null,
    connectDevice: vi.fn().mockResolvedValue(undefined),
    ensureDeviceConnection: vi.fn().mockResolvedValue(true),
    simulatorLayouts: [{ id: "layout", name: "Strip", type: "line" as const, pixelCount: 64 }],
    activeSimulatorLayoutId: "layout",
    setActiveSimulatorLayout: vi.fn(),
    addSimulatorLayout: vi.fn(),
    updateSimulatorLayout: vi.fn(),
    removeSimulatorLayout: vi.fn(),
    deviceStripConfig: { pin: 2, pixelCount: 64, colorOrder: "GRB" as const },
    deviceStripConfigStatus: "idle" as const,
    deviceStripConfigError: null,
    fetchDeviceStripConfig: vi.fn(),
    applyDeviceStripConfig: vi.fn().mockResolvedValue(true),
    syncActiveSimulatorLayoutToDevice: vi.fn(),
    setShowSettings: vi.fn(),
  };
  return {
    store,
    storage,
    i18n,
    modes: ["websocket", "serial"] as Array<"websocket" | "serial">,
    nativeSerial: false,
    requestWebSerialPort: vi.fn(),
    listNativeSerialPorts: vi.fn().mockResolvedValue([]),
  };
});

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("../utils/connectionModes", async () => {
  const actual = await vi.importActual<typeof import("../utils/connectionModes")>(
    "../utils/connectionModes",
  );
  return {
    ...actual,
    getAvailableConnectionModes: () => mocks.modes,
    isNativeSerialAvailable: () => mocks.nativeSerial,
  };
});

vi.mock("../serialUpload", () => ({
  requestWebSerialPort: () => mocks.requestWebSerialPort(),
  listNativeSerialPorts: () => mocks.listNativeSerialPorts(),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: mocks.i18n,
  }),
}));

describe("Settings strip configuration", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.stubGlobal("localStorage", mocks.storage);
    mocks.store.ip = "";
    mocks.store.connectionStatus = "connected";
    mocks.store.connectionType = "websocket";
    mocks.store.serialPort = null;
    mocks.store.deviceStripConfigStatus = "idle";
    mocks.modes = ["websocket", "serial"];
    mocks.nativeSerial = false;
    mocks.listNativeSerialPorts.mockResolvedValue([]);
    mocks.requestWebSerialPort.mockResolvedValue({ id: "port" });
  });

  it("sends edited physical strip settings to the device", async () => {
    render(<Settings />);

    fireEvent.click(screen.getByRole("tab", { name: "device" }));
    fireEvent.change(screen.getByLabelText("gpio_pin"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "apply_to_device" }));

    await waitFor(() => {
      expect(mocks.store.applyDeviceStripConfig).toHaveBeenCalledWith({
        pin: 5,
        pixelCount: 64,
        colorOrder: "GRB",
      });
    });
  });

  it("applies strip settings over USB serial when that option is chosen", async () => {
    mocks.requestWebSerialPort.mockResolvedValue({ id: "port" });

    render(<Settings />);
    fireEvent.click(screen.getByRole("tab", { name: "device" }));
    fireEvent.change(screen.getByLabelText("gpio_pin"), {
      target: { value: "5" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "tooltip_choose_connection (apply_to_device)" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: /upload_via_serial/ }));

    await waitFor(() => {
      expect(mocks.requestWebSerialPort).toHaveBeenCalledOnce();
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({
        mode: "serial",
        port: { id: "port" },
      });
    });
    await waitFor(() => {
      expect(mocks.store.applyDeviceStripConfig).toHaveBeenCalledWith({
        pin: 5,
        pixelCount: 64,
        colorOrder: "GRB",
      });
    });
  });

  it("reads strip settings over a remembered native serial port", async () => {
    mocks.nativeSerial = true;
    mocks.store.serialPort = "/dev/ttyUSB0";

    render(<Settings />);
    fireEvent.click(screen.getByRole("tab", { name: "device" }));
    fireEvent.click(
      screen.getByRole("button", { name: "tooltip_choose_connection (read_from_device)" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: /upload_via_serial/ }));

    await waitFor(() => {
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({
        mode: "serial",
        path: "/dev/ttyUSB0",
      });
    });
    await waitFor(() => {
      expect(mocks.store.fetchDeviceStripConfig).toHaveBeenCalledOnce();
    });
  });

  it("groups settings into general, connection, device, and simulator tabs", () => {
    render(<Settings />);

    expect(screen.getByRole("tab", { name: "general" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "connection" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "device" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "simulator" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "connection" }));

    expect(screen.getByLabelText("ip_address")).toBeTruthy();
    expect(screen.getByText("connection_status_connected")).toBeTruthy();
    expect(screen.getByRole("button", { name: "upload_via_serial" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "upload_via_websocket" })).toBeTruthy();
    // The controller's own Wi-Fi settings live with the connection settings.
    expect(screen.getByText("device_wifi")).toBeTruthy();
    expect(screen.getByLabelText("wifi_ssid")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "simulator" }));

    expect(screen.getByDisplayValue("Strip")).toBeTruthy();
  });

  it("reconnects over Wi-Fi from the connection settings tab", async () => {
    render(<Settings />);

    fireEvent.click(screen.getByRole("tab", { name: "connection" }));
    fireEvent.click(screen.getByRole("button", { name: "reconnect" }));

    await waitFor(() => {
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({ mode: "websocket" });
    });
  });

  it("connects over a native serial port from the connection settings tab", async () => {
    mocks.nativeSerial = true;
    mocks.listNativeSerialPorts.mockResolvedValue([
      { path: "/dev/cu.usbmodem1101", name: "USB JTAG/serial debug unit" },
    ]);

    render(<Settings />);
    fireEvent.click(screen.getByRole("tab", { name: "connection" }));
    fireEvent.click(screen.getByRole("button", { name: "upload_via_serial" }));

    await waitFor(() => {
      expect(screen.getByText(/usbmodem1101/)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole("button", { name: "reconnect" }));

    await waitFor(() => {
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({
        mode: "serial",
        path: "/dev/cu.usbmodem1101",
      });
    });
  });

  it("requests a browser serial port from the connection settings tab", async () => {
    render(<Settings />);
    fireEvent.click(screen.getByRole("tab", { name: "connection" }));
    fireEvent.click(screen.getByRole("button", { name: "upload_via_serial" }));
    fireEvent.click(screen.getByRole("button", { name: "reconnect" }));

    await waitFor(() => {
      expect(mocks.requestWebSerialPort).toHaveBeenCalledOnce();
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({
        mode: "serial",
        port: { id: "port" },
      });
    });
  });

  it("changes and saves the selected language", () => {
    render(<Settings />);

    fireEvent.mouseDown(screen.getAllByLabelText("language").at(-1)!);
    fireEvent.click(screen.getByRole("option", { name: "English" }));

    expect(mocks.storage.setItem).toHaveBeenCalledWith("neopixel-blocks-language", "en");
    expect(mocks.i18n.changeLanguage).toHaveBeenCalledWith("en");
  });
});
