import { PlayArrow } from "@mui/icons-material";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DeviceActionButton from "./DeviceActionButton";

const mocks = vi.hoisted(() => ({
  modes: ["websocket", "serial"] as Array<"websocket" | "serial">,
}));

vi.mock("../utils/connectionModes", () => ({
  getAvailableConnectionModes: () => mocks.modes,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const renderButton = (props: Partial<ComponentProps<typeof DeviceActionButton>> = {}) =>
  render(
    <DeviceActionButton
      connectionType="websocket"
      ip="10.0.0.8"
      label="run"
      menuAriaLabel="choose-run"
      onClick={vi.fn()}
      onSelectMode={vi.fn()}
      serialPort={null}
      startIcon={<PlayArrow />}
      tooltip="tooltip_run"
      {...props}
    />,
  );

describe("DeviceActionButton", () => {
  beforeEach(() => {
    mocks.modes = ["websocket", "serial"];
  });

  it("disables a transport that the environment cannot use", () => {
    mocks.modes = ["websocket"];
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "choose-run" }));

    expect(
      screen.getByRole("menuitem", { name: /upload_via_serial/ }).getAttribute("aria-disabled"),
    ).toBe("true");
    expect(
      screen.getByRole("menuitem", { name: /upload_via_websocket/ }).getAttribute("aria-disabled"),
    ).not.toBe("true");
  });

  it("disables Wi-Fi when only serial is available", () => {
    mocks.modes = ["serial"];
    renderButton({ connectionType: "serial", serialPort: "/dev/ttyUSB0" });

    fireEvent.click(screen.getByRole("button", { name: "choose-run" }));

    expect(
      screen.getByRole("menuitem", { name: /upload_via_websocket/ }).getAttribute("aria-disabled"),
    ).toBe("true");
    expect(
      screen.getByRole("menuitem", { name: /upload_via_serial/ }).getAttribute("aria-disabled"),
    ).not.toBe("true");
  });

  it("marks the remembered connection as selected", () => {
    renderButton({ connectionType: "serial", serialPort: "/dev/ttyUSB0" });

    fireEvent.click(screen.getByRole("button", { name: "choose-run" }));

    expect(screen.getByRole("menuitem", { name: /upload_via_serial/ }).className).toContain(
      "Mui-selected",
    );
    expect(screen.getByRole("menuitem", { name: /upload_via_websocket/ }).className).not.toContain(
      "Mui-selected",
    );
  });
});
