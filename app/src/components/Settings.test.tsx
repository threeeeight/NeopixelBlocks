import { fireEvent, render, screen } from "@testing-library/react";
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
  return { store, storage, i18n };
});

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: mocks.i18n,
  }),
}));

describe("Settings strip configuration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("localStorage", mocks.storage);
  });

  it("sends edited physical strip settings to the device", () => {
    render(<Settings />);

    fireEvent.click(screen.getByRole("tab", { name: "device" }));
    fireEvent.change(screen.getByLabelText("GPIO pin"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply to device" }));

    expect(mocks.store.applyDeviceStripConfig).toHaveBeenCalledWith({
      pin: 5,
      pixelCount: 64,
      colorOrder: "GRB",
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

    fireEvent.click(screen.getByRole("tab", { name: "simulator" }));

    expect(screen.getByDisplayValue("Strip")).toBeTruthy();
  });

  it("reconnects from the connection settings tab", () => {
    render(<Settings />);

    fireEvent.click(screen.getByRole("tab", { name: "connection" }));
    fireEvent.click(screen.getByRole("button", { name: "reconnect" }));

    expect(mocks.store.reconnect).toHaveBeenCalledOnce();
  });

  it("changes and saves the selected language", () => {
    render(<Settings />);

    fireEvent.mouseDown(screen.getAllByLabelText("language").at(-1)!);
    fireEvent.click(screen.getByRole("option", { name: "English" }));

    expect(mocks.storage.setItem).toHaveBeenCalledWith("neopixel-blocks-language", "en");
    expect(mocks.i18n.changeLanguage).toHaveBeenCalledWith("en");
  });
});
