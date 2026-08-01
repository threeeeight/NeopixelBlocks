import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Settings from "./Settings";

const mocks = vi.hoisted(() => {
  const store = {
    ip: "",
    setIp: vi.fn(),
    simulatorLayouts: [
      { id: "layout", name: "Strip", type: "line" as const, pixelCount: 64 },
    ],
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
  return { store };
});

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("Settings strip configuration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends edited physical strip settings to the device", () => {
    render(<Settings />);

    fireEvent.click(screen.getByRole("tab", { name: "Device" }));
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

  it("groups settings into connection, device, and simulator tabs", () => {
    render(<Settings />);

    expect(screen.getByRole("tab", { name: "Connection" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Device" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Simulator" })).toBeTruthy();
    expect(screen.getByLabelText("ip_address")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Simulator" }));

    expect(screen.getByDisplayValue("Strip")).toBeTruthy();
  });
});
