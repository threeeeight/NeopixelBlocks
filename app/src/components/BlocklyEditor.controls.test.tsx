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
    getTopBlocks: vi.fn((): unknown[] => []),
    getFlyout: () => null,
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
    restoreFile: vi.fn(),
    queueSend: vi.fn().mockResolvedValue(undefined),
    connectDevice: vi.fn().mockResolvedValue(undefined),
    ensureDeviceConnection: vi.fn().mockResolvedValue(false),
    connectionStatus: "connected",
    connectionType: "websocket" as "websocket" | "serial",
    serialPort: null,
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
    workspaceToDeviceCode: vi.fn(),
    prependPixelCountVariables: vi.fn((code: string) => code),
    ensurePixelCountVariables: vi.fn(),
    modes: ["websocket", "serial"] as Array<"websocket" | "serial">,
    nativeSerial: false,
    requestWebSerialPort: vi.fn(),
    listNativeSerialPorts: vi.fn(),
    generateArduinoSketch: vi.fn(),
    sketchFilename: vi.fn((name: string) => `${name}.ino`),
    downloadText: vi.fn(),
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
  workspaceToDeviceCode: mocks.workspaceToDeviceCode,
  prependPixelCountVariables: mocks.prependPixelCountVariables,
}));

vi.mock("blockly/javascript", () => ({
  javascriptGenerator: {
    forBlock: {},
    workspaceToCode: mocks.workspaceToCode,
  },
}));

vi.mock("./blockly/arduinoGenerator", () => ({
  generateArduinoSketch: mocks.generateArduinoSketch,
  sketchFilename: mocks.sketchFilename,
}));

vi.mock("../utils/download", () => ({
  downloadJSON: vi.fn(),
  downloadText: mocks.downloadText,
}));

vi.mock("blockly/blocks", () => ({}));
vi.mock("./blockly/toolbox", () => ({ default: "" }));
vi.mock("./EditorTabBar", () => ({ default: () => null }));
// Minimal stand-in that lets tests trigger a delete like the real dialog does.
vi.mock("./FileBrowserDialog", () => ({
  default: (props: {
    onDeleteFile: (fileId: string, event: { stopPropagation: () => void }) => void;
  }) => (
    <button
      type="button"
      onClick={() => props.onDeleteFile("file-del", { stopPropagation: () => {} })}
    >
      delete-file-del
    </button>
  ),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("../utils/connectionModes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../utils/connectionModes")>();
  return {
    ...actual,
    getAvailableConnectionModes: () => mocks.modes,
    isNativeSerialAvailable: () => mocks.nativeSerial,
  };
});

vi.mock("../serialUpload", () => ({
  requestWebSerialPort: mocks.requestWebSerialPort,
  listNativeSerialPorts: mocks.listNativeSerialPorts,
}));

describe("BlocklyEditor controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.workspace.getTopBlocks.mockReturnValue([]);
    mocks.workspaceToCode.mockReturnValue("");
    mocks.store.ip = "";
    mocks.store.connectionStatus = "connected";
    mocks.store.connectionType = "websocket";
    mocks.store.ensureDeviceConnection.mockResolvedValue(false);
    mocks.store.serialPort = null;
    mocks.modes = ["websocket", "serial"];
    mocks.nativeSerial = false;
    mocks.requestWebSerialPort.mockResolvedValue({ id: "port" });
    mocks.listNativeSerialPorts.mockResolvedValue([]);
    mocks.generateArduinoSketch.mockReturnValue("#include <Adafruit_NeoPixel.h>\n");
    mocks.store.getActiveFile.mockReturnValue({ id: "file-1", name: "Chase" });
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

  it("simulates generated code on the preview instead of the device", async () => {
    mocks.workspaceToCode.mockReturnValue("await setPixelColor(1, 2, 3, 4);\nawait show();\n");

    render(<BlocklyEditor />);
    mocks.store.resetSimulator.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "tooltip_simulate" }));

    await waitFor(() => {
      expect(mocks.store.setSimulatorPixelColor).toHaveBeenCalledWith(1, 2, 3, 4);
      expect(mocks.store.simulatorShow).toHaveBeenCalledOnce();
    });
    expect(mocks.store.resetSimulator).toHaveBeenCalledOnce();
    expect(mocks.store.setShowPreview).toHaveBeenCalledWith(true);
    expect(mocks.store.queueSend).not.toHaveBeenCalled();
    expect(mocks.prependPixelCountVariables).toHaveBeenCalledWith(
      "await setPixelColor(1, 2, 3, 4);\nawait show();\n",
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

  it("shows an error toast when the upload fails", async () => {
    mocks.workspaceToDeviceCode.mockReturnValue("x");
    mocks.store.queueSend.mockRejectedValueOnce(new Error("boom"));

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_upload" }));

    expect(await screen.findByText("upload_failed")).toBeTruthy();
  });

  it("uploads generated code over the remembered connection", async () => {
    mocks.workspaceToDeviceCode.mockReturnValue("setPixelColor(0, 255, 0, 0);");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_upload" }));

    await waitFor(() => {
      expect(mocks.store.queueSend).toHaveBeenCalledWith({
        cmd: "saveJS",
        code: "setPixelColor(0, 255, 0, 0);",
        id: 1,
      });
    });
    expect(screen.queryByText("upload_choose_connection")).toBeNull();
    expect(mocks.store.connectDevice).not.toHaveBeenCalled();
    expect(mocks.workspaceToDeviceCode).toHaveBeenCalledWith(mocks.workspace, 64);
    expect(await screen.findByText("upload_success")).toBeTruthy();
  });

  it("exposes Wi-Fi and USB serial from the Run chevron when both are available", () => {
    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_choose_connection (run)" }));

    expect(screen.getByRole("menuitem", { name: /upload_via_websocket/ })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: /upload_via_serial/ })).toBeTruthy();
  });

  it("switches to Wi-Fi from the Run menu then runs", async () => {
    mocks.store.ip = "10.0.0.8";
    mocks.store.connectionType = "serial";
    mocks.workspaceToCode.mockReturnValue("await setPixelColor(1, 2, 3, 4);");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_choose_connection (run)" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /upload_via_websocket/ }));

    await waitFor(() => {
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({ mode: "websocket" });
    });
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
  });

  it("switches to USB serial from the Upload menu then uploads", async () => {
    mocks.store.ip = "10.0.0.8";
    mocks.workspaceToCode.mockReturnValue("setPixelColor(0, 255, 0, 0);");
    mocks.requestWebSerialPort.mockResolvedValue({ id: "port" });

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_choose_connection (upload)" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /upload_via_serial/ }));

    await waitFor(() => {
      expect(mocks.requestWebSerialPort).toHaveBeenCalledOnce();
      expect(mocks.store.connectDevice).toHaveBeenCalledWith({
        mode: "serial",
        port: { id: "port" },
      });
    });
    await waitFor(() => {
      expect(mocks.store.queueSend).toHaveBeenCalledWith({
        cmd: "saveJS",
        code: "setPixelColor(0, 255, 0, 0);",
        id: 1,
      });
    });
  });

  it("opens the chooser when Wi-Fi is picked without an IP", async () => {
    mocks.store.ip = "";

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_choose_connection (run)" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /upload_via_websocket/ }));

    await waitFor(() => {
      expect(screen.getByText("upload_choose_connection")).toBeTruthy();
    });
    expect(mocks.store.connectDevice).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "upload_via_websocket" }).className).toContain(
      "Mui-selected",
    );
  });

  it("asks for a connection when Upload is clicked while disconnected", async () => {
    mocks.store.connectionStatus = "disconnected";
    mocks.store.ensureDeviceConnection.mockResolvedValue(false);

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_upload" }));

    await waitFor(() => {
      expect(screen.getByText("upload_choose_connection")).toBeTruthy();
    });
    expect(mocks.store.queueSend).not.toHaveBeenCalled();
  });

  it("asks for a connection when Run is clicked while disconnected", async () => {
    mocks.store.connectionStatus = "disconnected";
    mocks.store.ensureDeviceConnection.mockResolvedValue(false);

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_run" }));

    await waitFor(() => {
      expect(screen.getByText("upload_choose_connection")).toBeTruthy();
    });
    expect(mocks.store.queueSend).not.toHaveBeenCalled();
  });

  it("exports Arduino C++ from the current workspace and strip config", () => {
    mocks.generateArduinoSketch.mockReturnValue("void setup() {\n  strip.show();\n}\n");

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "tooltip_choose_connection (upload)" }));
    fireEvent.click(screen.getByRole("menuitem", { name: /export_arduino/ }));

    expect(mocks.generateArduinoSketch).toHaveBeenCalledWith(mocks.workspace, {
      pin: 2,
      pixelCount: 64,
      colorOrder: "GRB",
    });
    expect(screen.getByText(/strip\.show/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "download_ino" }));
    expect(mocks.downloadText).toHaveBeenCalledWith(
      "void setup() {\n  strip.show();\n}\n",
      "Chase.ino",
    );
  });

  it("opens settings from the settings cog", () => {
    render(<BlocklyEditor />);

    fireEvent.click(screen.getByRole("button", { name: "tooltip_settings" }));

    expect(mocks.store.setShowSettings).toHaveBeenCalledWith(true);
  });

  it("combines the connection IP and status and opens settings when clicked", () => {
    mocks.store.ip = "192.168.1.50";

    render(<BlocklyEditor />);

    expect(screen.getByText("192.168.1.50 • connection_status_connected")).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: "192.168.1.50 • connection_status_connected",
      }),
    );

    expect(mocks.store.setShowSettings).toHaveBeenCalledWith(true);
  });

  it("shows a neutral 'not connected' status instead of an error", () => {
    mocks.store.connectionStatus = "disconnected";

    render(<BlocklyEditor />);

    const chip = screen.getByText("not_connected").closest(".MuiChip-root");
    expect(chip).toBeTruthy();
    expect(chip?.className).not.toContain("colorError");
  });

  it("uses an internally scrollable, pannable, zoomable workspace", () => {
    mocks.workspace.getTopBlocks.mockReturnValue([
      {
        getRelativeToSurfaceXY: () => ({ x: 0, y: 0 }),
        getHeightWidth: () => ({ width: 100, height: 40 }),
      },
    ]);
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
    mocks.workspace.getTopBlocks.mockReturnValue([
      {
        getRelativeToSurfaceXY: () => ({ x: 0, y: 0 }),
        getHeightWidth: () => ({ width: 100, height: 40 }),
      },
    ]);
    render(<BlocklyEditor />);

    fireEvent.click(screen.getByRole("button", { name: "tooltip_minimize_workspace_overview" }));
    expect(screen.getByRole("button", { name: "tooltip_show_workspace_overview" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "tooltip_show_workspace_overview" }));
    expect(screen.getByLabelText("workspace_overview")).toBeTruthy();
  });

  it("shows a start hint instead of the overview when the program is empty", () => {
    mocks.store.activeTabId = "file-empty";
    mocks.store.getActiveFile.mockReturnValue({ id: "file-empty", name: "Empty", content: null });

    render(<BlocklyEditor />);

    expect(screen.getByText("empty_workspace_title")).toBeTruthy();
    expect(screen.getByRole("button", { name: "load_example" })).toBeTruthy();
    expect(screen.queryByLabelText("workspace_overview")).toBeNull();
  });

  it("clears the simulator when another file is opened", () => {
    mocks.store.activeTabId = "file-2";
    mocks.store.getActiveFile.mockReturnValue({ id: "file-2", name: "Other", content: null });

    render(<BlocklyEditor />);

    expect(mocks.store.resetSimulator).toHaveBeenCalled();
  });

  it("deletes a file right away and can undo it, reopening its tab", async () => {
    const file = { id: "file-del", name: "Rainbow", content: null, createdAt: 1, updatedAt: 1 };
    mocks.store.getFile.mockReturnValue(file);
    mocks.store.tabs = [{ id: "tab-del", fileId: "file-del" }] as never[];

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "delete-file-del" }));

    expect(mocks.store.deleteFile).toHaveBeenCalledWith("file-del");
    expect(await screen.findByText("file_deleted")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "undo" }));

    expect(mocks.store.restoreFile).toHaveBeenCalledWith(file);
    expect(mocks.store.openTab).toHaveBeenCalledWith("file-del");
    mocks.store.tabs = [];
  });

  it("does not reopen a tab on undo when the file was not open", async () => {
    const file = { id: "file-del", name: "Rainbow", content: null, createdAt: 1, updatedAt: 1 };
    mocks.store.getFile.mockReturnValue(file);
    mocks.store.tabs = [];

    render(<BlocklyEditor />);
    fireEvent.click(screen.getByRole("button", { name: "delete-file-del" }));
    fireEvent.click(await screen.findByRole("button", { name: "undo" }));

    expect(mocks.store.restoreFile).toHaveBeenCalledWith(file);
    expect(mocks.store.openTab).not.toHaveBeenCalledWith("file-del");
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
