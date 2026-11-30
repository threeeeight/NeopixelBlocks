import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UploadDialog from "./UploadDialog";

const mocks = vi.hoisted(() => ({
  modes: ["websocket", "serial"] as Array<"websocket" | "serial">,
  nativeSerial: false,
  requestWebSerialPort: vi.fn(),
  listNativeSerialPorts: vi.fn(),
}));

vi.mock("../utils/connectionModes", () => ({
  getAvailableConnectionModes: () => mocks.modes,
  serialUnavailableReason: () => "serial_unavailable",
  isNativeSerialAvailable: () => mocks.nativeSerial,
}));

vi.mock("../utils/isTauri", () => ({
  isTauri: () => mocks.nativeSerial,
}));

vi.mock("../serialUpload", () => ({
  requestWebSerialPort: mocks.requestWebSerialPort,
  listNativeSerialPorts: mocks.listNativeSerialPorts,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("UploadDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.modes = ["websocket", "serial"];
    mocks.nativeSerial = false;
    mocks.requestWebSerialPort.mockResolvedValue({ id: "port" });
    mocks.listNativeSerialPorts.mockResolvedValue([]);
  });

  it("lets the user pick WebSocket or serial", () => {
    const onConfirm = vi.fn();
    render(
      <UploadDialog
        open
        ip="10.0.0.8"
        confirmLabel="upload"
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText("upload_via_websocket")).toBeTruthy();
    expect(screen.getByText("upload_via_serial")).toBeTruthy();
    expect(screen.getByText("10.0.0.8")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "upload" }));
    expect(onConfirm).toHaveBeenCalledWith({ mode: "websocket" });
  });

  it("requests a browser serial port when serial is chosen", async () => {
    const onConfirm = vi.fn();
    render(
      <UploadDialog open ip="" confirmLabel="upload" onClose={vi.fn()} onConfirm={onConfirm} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "upload_via_serial" }));
    fireEvent.click(screen.getByRole("button", { name: "upload" }));

    expect(mocks.requestWebSerialPort).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith({
        mode: "serial",
        port: { id: "port" },
      });
    });
  });

  it("disables a transport that the environment cannot use", () => {
    mocks.modes = ["websocket"];
    render(<UploadDialog open ip="" confirmLabel="upload" onClose={vi.fn()} onConfirm={vi.fn()} />);

    expect(
      screen.getByRole("button", { name: "upload_via_serial" }).getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("selects the initial connection mode when provided", () => {
    render(
      <UploadDialog
        open
        ip="10.0.0.8"
        initialMode="serial"
        confirmLabel="upload"
        onClose={vi.fn()}
        onConfirm={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "upload_via_serial" }).className).toContain(
      "Mui-selected",
    );
    expect(screen.getByRole("button", { name: "upload_via_websocket" }).className).not.toContain(
      "Mui-selected",
    );
  });
});
