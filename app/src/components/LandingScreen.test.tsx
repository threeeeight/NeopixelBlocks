import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EXAMPLES } from "../stores/examples";
import LandingScreen from "./LandingScreen";

const mocks = vi.hoisted(() => ({
  store: {
    files: [
      { id: "old", name: "Old", updatedAt: 1 },
      { id: "main", name: "Main", updatedAt: 2 },
    ],
    toggleShowSchool: vi.fn(),
    importFile: vi.fn(),
    createFile: vi.fn(() => "new-file"),
    openTab: vi.fn(),
    setShowPreview: vi.fn(),
    requestSimulatorRun: vi.fn(),
    setShowLanding: vi.fn(),
    setShowEspInstall: vi.fn(),
  },
}));

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

describe("LandingScreen", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows a card for every example", () => {
    render(<LandingScreen />);
    for (const example of EXAMPLES) {
      expect(screen.getByText(example.nameKey)).toBeTruthy();
    }
  });

  it("opens an example, shows the simulator and runs it", () => {
    render(<LandingScreen />);
    const example = EXAMPLES[0];
    fireEvent.click(screen.getByText(example.nameKey));
    expect(mocks.store.importFile).toHaveBeenCalledWith({
      name: example.nameKey,
      content: example.content,
    });
    expect(mocks.store.setShowPreview).toHaveBeenCalledWith(true);
    expect(mocks.store.requestSimulatorRun).toHaveBeenCalled();
    expect(mocks.store.setShowLanding).toHaveBeenCalledWith(false);
  });

  it("continue editing only closes the landing screen", () => {
    render(<LandingScreen />);
    fireEvent.click(screen.getByRole("button", { name: "landing_continue" }));
    expect(mocks.store.setShowLanding).toHaveBeenCalledWith(false);
    expect(mocks.store.importFile).not.toHaveBeenCalled();
    expect(mocks.store.createFile).not.toHaveBeenCalled();
  });

  it("opens the ESP32 install guide without leaving the landing screen", () => {
    render(<LandingScreen />);
    fireEvent.click(screen.getByRole("button", { name: "landing_full_guide" }));
    expect(mocks.store.setShowEspInstall).toHaveBeenCalledWith(true);
    expect(mocks.store.setShowLanding).not.toHaveBeenCalled();
  });

  it("lists recent programs, newest first, and opens one", () => {
    render(<LandingScreen />);
    const items = screen.getAllByRole("button", { name: /^(Main|Old)/ });
    expect(items.map((item) => item.textContent?.startsWith("Main"))).toEqual([true, false]);
    fireEvent.click(items[1]);
    expect(mocks.store.openTab).toHaveBeenCalledWith("old");
    expect(mocks.store.setShowLanding).toHaveBeenCalledWith(false);
  });

  it("new empty program creates and opens a file", () => {
    render(<LandingScreen />);
    fireEvent.click(screen.getByRole("button", { name: "landing_new_program" }));
    expect(mocks.store.createFile).toHaveBeenCalled();
    expect(mocks.store.openTab).toHaveBeenCalledWith("new-file");
    expect(mocks.store.setShowLanding).toHaveBeenCalledWith(false);
  });
});
