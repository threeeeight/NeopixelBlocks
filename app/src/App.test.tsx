import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const state = vi.hoisted(() => ({ showSettings: false, showSchool: false }));

vi.mock("./stores/app", () => ({
  default: (selector: (s: typeof state) => unknown) => selector(state),
}));
vi.mock("./components/BlocklyEditor", () => ({ default: () => <div>blockly-editor</div> }));
vi.mock("./components/Footer", () => ({ default: () => <div>footer</div> }));
vi.mock("./components/Settings", () => ({ default: () => <div>settings</div> }));
vi.mock("./components/School", () => ({ default: () => <div>school</div> }));

describe("App", () => {
  afterEach(() => {
    cleanup();
    state.showSettings = false;
    state.showSchool = false;
  });

  it("renders editor and footer without dialogs by default", () => {
    render(<App />);
    expect(screen.getByText("blockly-editor")).toBeTruthy();
    expect(screen.getByText("footer")).toBeTruthy();
    expect(screen.queryByText("settings")).toBeNull();
    expect(screen.queryByText("school")).toBeNull();
  });

  it("shows settings and school dialogs when enabled in the store", () => {
    state.showSettings = true;
    state.showSchool = true;
    render(<App />);
    expect(screen.getByText("settings")).toBeTruthy();
    expect(screen.getByText("school")).toBeTruthy();
  });
});
