import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import EspInstallDialog, { FIRMWARE_UPLOADER_URL } from "./EspInstallDialog";

const mocks = vi.hoisted(() => ({
  store: { setShowEspInstall: vi.fn() },
}));

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("EspInstallDialog", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("links to the web firmware uploader", () => {
    render(<EspInstallDialog />);
    const link = screen.getByRole("link", { name: /esp_open_uploader/ });
    expect(link.getAttribute("href")).toBe(FIRMWARE_UPLOADER_URL);
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("closes via the close button", () => {
    render(<EspInstallDialog />);
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(mocks.store.setShowEspInstall).toHaveBeenCalledWith(false);
  });
});
