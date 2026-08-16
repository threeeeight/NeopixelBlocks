import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BlocklyEditor from "./BlocklyEditor";

const mocks = vi.hoisted(() => {
  const workspace = {
    addChangeListener: vi.fn(),
    clear: vi.fn(),
    dispose: vi.fn(),
    getAllBlocks: () => [],
    getMetricsManager: () => ({
      getViewMetrics: () => ({ left: 0, top: 0, width: 800, height: 600 }),
    }),
    getVariableMap: () => ({ getAllVariables: () => [] }),
    getTopBlocks: () => [],
    removeChangeListener: vi.fn(),
    scroll: vi.fn(),
    setScale: vi.fn(),
  };
  const inject = vi.fn(() => workspace);

  const store = {
    ip: "",
    files: [],
    exportFile: vi.fn(),
    tabs: [],
    activeTabId: null,
    getActiveFile: vi.fn(),
    updateFile: vi.fn(),
    openTab: vi.fn(),
    closeTab: vi.fn(),
    setActiveTab: vi.fn(),
    createFile: vi.fn(),
    getFile: vi.fn(),
    deleteFile: vi.fn(),
    queueSend: vi.fn().mockResolvedValue(undefined),
    connectionStatus: "connected",
    reconnect: vi.fn(),
    init: vi.fn(),
    doPing: vi.fn(),
    setShowPreview: vi.fn(),
    resetSimulator: vi.fn(),
    setSimulatorPixelColor: vi.fn(),
    setSimulatorColor: vi.fn(),
    simulatorShow: vi.fn(),
    clearSimulator: vi.fn(),
    simulatorRunRequested: 0,
    simulatorStopRequested: 0,
    clearSimulatorRunRequest: vi.fn(),
    clearSimulatorStopRequest: vi.fn(),
    run: vi.fn(),
    stop: vi.fn(),
    setSimulatorVariables: vi.fn(),
    setShowSettings: vi.fn(),
    deviceStripConfig: { pin: 2, pixelCount: 64, colorOrder: "GRB" as const },
    getActiveSimulatorLayout: vi.fn(() => ({
      id: "layout",
      name: "Layout",
      type: "line" as const,
      pixelCount: 64,
    })),
  };

  return {
    store,
    workspace,
    inject,
    workspaceToCode: vi.fn(),
    setUploadMode: vi.fn(),
    prependPixelCountVariables: vi.fn((code: string) => code),
    ensurePixelCountVariables: vi.fn(),
  };
});

vi.mock("../stores/app", () => ({
  default: Object.assign(
    (selector: (state: typeof mocks.store) => unknown) => selector(mocks.store),
    { getState: () => mocks.store },
  ),
}));

vi.mock("./blockly/Blockly", () => ({
  default: {
    inject: mocks.inject,
    serialization: {
      workspaces: {
        load: vi.fn(),
        save: vi.fn(),
      },
    },
  },
  ensurePixelCountVariables: mocks.ensurePixelCountVariables,
  PIXEL_COUNT_VARIABLES: ["number_of_pixels", "number_of_pixels_minus_one"],
}));

vi.mock("./blockly/generator", () => ({
  setUploadMode: mocks.setUploadMode,
  prependPixelCountVariables: mocks.prependPixelCountVariables,
}));

vi.mock("blockly/javascript", () => ({
  javascriptGenerator: {
    forBlock: {},
    workspaceToCode: mocks.workspaceToCode,
  },
}));

vi.mock("blockly/blocks", () => ({}));
vi.mock("./blockly/toolbox", () => ({ default: "" }));
vi.mock("./EditorTabBar", () => ({ default: () => null }));
vi.mock("./FileBrowserDialog", () => ({ default: () => null }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe("BlocklyEditor controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspaceToCode.mockReturnValue("");
    mocks.store.ip = "";
    mocks.store.connectionStatus = "connected";
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("runs generated device code when Run is clicked", async () => {
    mocks.workspaceToCode.mockReturnValue("await setPixelColor(1, 2, 3, 4);");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_run" }));

    await waitFor(() => {
      expect(mocks.store.queueSend).toHaveBeenCalledWith({
        cmd: "setPixelColor",
        index: 1,
        r: 2,
        g: 3,
        b: 4,
      });
    });
    expect(mocks.store.run).toHaveBeenCalledOnce();
    expect(mocks.store.stop).toHaveBeenCalledOnce();
    expect(mocks.prependPixelCountVariables).toHaveBeenCalledWith(
      "await setPixelColor(1, 2, 3, 4);",
      64,
    );
  });

  it("stops a running program when Stop is clicked", async () => {
    vi.useFakeTimers();
    mocks.workspaceToCode.mockReturnValue("await delay(1000);");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_run" }));
    fireEvent.click(screen.getByRole("button", { name: "tooltip_stop" }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(mocks.store.stop).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "tooltip_run" })).toBeTruthy();
  });

  it("uploads generated code and restores normal generation mode", async () => {
    mocks.workspaceToCode.mockReturnValue("setPixelColor(0, 255, 0, 0);");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_upload" }));

    await waitFor(() => {
      expect(mocks.store.queueSend).toHaveBeenCalledWith({
        cmd: "saveJS",
        code: "setPixelColor(0, 255, 0, 0);",
      });
    });
    expect(mocks.setUploadMode).toHaveBeenNthCalledWith(1, true);
    expect(mocks.setUploadMode).toHaveBeenLastCalledWith(false);
    expect(mocks.prependPixelCountVariables).toHaveBeenCalledWith(
      "setPixelColor(0, 255, 0, 0);",
      64,
    );
  });

  it("opens settings from the settings cog", () => {
    render(<BlocklyEditor />);

    fireEvent.click(screen.getByRole("button", { name: "tooltip_settings" }));

    expect(mocks.store.setShowSettings).toHaveBeenCalledWith(true);
  });

  it("combines the connection IP and status and opens settings when clicked", () => {
    mocks.store.ip = "";

    render(<BlocklyEditor />);

    expect(screen.getByText("no_ip_address_configured • connection_status_connected")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "no_ip_address_configured • connection_status_connected",
      }),
    );

    expect(mocks.store.setShowSettings).toHaveBeenCalledWith(true);
  });

  it("uses an internally scrollable, pannable, zoomable workspace", () => {
    render(<BlocklyEditor />);

    expect(screen.getByLabelText("workspace_overview")).toBeTruthy();
    expect(mocks.inject).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        move: {
          drag: true,
          scrollbars: true,
          wheel: false,
        },
        zoom: {
          pinch: true,
          startScale: 1,
          wheel: true,
        },
        trashcan: false,
      }),
    );
  });

  it("can minimize and restore the workspace overview", () => {
    render(<BlocklyEditor />);

    fireEvent.click(screen.getByRole("button", { name: "tooltip_minimize_workspace_overview" }));
    expect(screen.getByRole("button", { name: "tooltip_show_workspace_overview" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "tooltip_show_workspace_overview" }));
    expect(screen.getByLabelText("workspace_overview")).toBeTruthy();
  });

  it("resets the viewport to the top-left when loading a file", () => {
    mocks.store.activeTabId = "file-1";
    mocks.store.getActiveFile.mockReturnValue({
      id: "file-1",
      name: "Program",
      content: { blocks: { languageVersion: 0, blocks: [] } },
    });

    render(<BlocklyEditor />);

    expect(mocks.workspace.setScale).toHaveBeenCalledWith(1);
    expect(mocks.workspace.scroll).toHaveBeenCalledWith(0, 0);
  });
});
