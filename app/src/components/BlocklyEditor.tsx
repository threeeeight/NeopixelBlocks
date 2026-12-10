import { useEffect, useRef, useState } from "react";
import Blockly, { ensurePixelCountVariables, PIXEL_COUNT_VARIABLES } from "./blockly/Blockly";
import "./blockly/generator";
import { javascriptGenerator } from "blockly/javascript";
import { prependPixelCountVariables, workspaceToDeviceCode } from "./blockly/generator";
import "blockly/blocks";
import {
  Circle,
  Close,
  Home,
  MapOutlined,
  PlayArrow,
  PlayCircleOutline,
  Settings,
  Stop,
  UploadFile,
} from "@mui/icons-material";

import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Snackbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import { createDeviceHost, createSimulatorHost, runGeneratedProgram } from "../runProgram";
import { requestWebSerialPort } from "../serialUpload";
import useAppStore, { type File as AppFile } from "../stores/app";
import {
  type ConnectionChoice,
  type ConnectionMode,
  isNativeSerialAvailable,
} from "../utils/connectionModes";
import { downloadJSON, downloadText } from "../utils/download";
import { getUserVariableNames } from "../utils/simulatorVariables";
import ArduinoExportDialog from "./ArduinoExportDialog";
import { generateArduinoSketch, sketchFilename } from "./blockly/arduinoGenerator";
import toolboxXmlString from "./blockly/toolbox";
import DeviceActionButton from "./DeviceActionButton";
import EditorTabBar from "./EditorTabBar";
import FileBrowserDialog from "./FileBrowserDialog";
import Preview from "./neopixel/Preview";
import UploadDialog from "./UploadDialog";

const updateBuiltInPixelVariableAssignments = (workspace: Blockly.WorkspaceSvg) => {
  workspace.getAllBlocks(false).forEach((block) => {
    if (block.type !== "variables_set" && block.type !== "math_change") return;

    const variable = workspace.getVariableById(block.getFieldValue("VAR"));
    const isBuiltIn = variable
      ? PIXEL_COUNT_VARIABLES.includes(variable.getName() as (typeof PIXEL_COUNT_VARIABLES)[number])
      : false;
    block.setWarningText(
      isBuiltIn ? i18next.t("builtin_variable_warning", { name: variable?.getName() }) : null,
    );
  });
};

/** Scrolls so the program's top-left corner is visible with a small margin. */
const scrollToBlocks = (workspace: Blockly.WorkspaceSvg) => {
  if (workspace.getTopBlocks(false).length === 0) {
    workspace.scroll(0, 0);
    return;
  }
  const box = workspace.getBlocksBoundingBox();
  const margin = 24;
  const scale = workspace.scale;
  workspace.scroll(margin - box.left * scale, margin - box.top * scale);
};

type WorkspaceRect = {
  height: number;
  width: number;
  x: number;
  y: number;
};

const getMinimapData = (workspace: Blockly.WorkspaceSvg) => {
  const view = workspace.getMetricsManager().getViewMetrics(true);
  const blocks: WorkspaceRect[] = workspace.getTopBlocks(false).map((block) => {
    const { x, y } = block.getRelativeToSurfaceXY();
    const { width, height } = block.getHeightWidth();
    return { x, y, width, height };
  });

  const left = Math.min(view.left, ...blocks.map((block) => block.x));
  const top = Math.min(view.top, ...blocks.map((block) => block.y));
  const right = Math.max(view.left + view.width, ...blocks.map((block) => block.x + block.width));
  const bottom = Math.max(view.top + view.height, ...blocks.map((block) => block.y + block.height));
  const padding = Math.max(80, Math.max(right - left, bottom - top) * 0.1);

  return {
    blocks,
    bounds: {
      x: left - padding,
      y: top - padding,
      width: right - left + padding * 2,
      height: bottom - top + padding * 2,
    },
    view: {
      x: view.left,
      y: view.top,
      width: view.width,
      height: view.height,
    },
  };
};

const WorkspaceMinimap = ({
  workspace,
  minimized,
  onToggle,
}: {
  workspace: Blockly.WorkspaceSvg;
  minimized: boolean;
  onToggle: () => void;
}) => {
  const { t } = useTranslation();
  const [data, setData] = useState(() => getMinimapData(workspace));

  useEffect(() => {
    const update = () => setData(getMinimapData(workspace));
    workspace.addChangeListener(update);
    window.addEventListener("resize", update);
    update();

    return () => {
      workspace.removeChangeListener(update);
      window.removeEventListener("resize", update);
    };
  }, [workspace]);

  const width = 180;
  const height = 120;
  const scale = Math.min(width / data.bounds.width, height / data.bounds.height);
  const offsetX = (width - data.bounds.width * scale) / 2;
  const offsetY = (height - data.bounds.height * scale) / 2;
  const project = (x: number, y: number) => ({
    x: offsetX + (x - data.bounds.x) * scale,
    y: offsetY + (y - data.bounds.y) * scale,
  });
  const viewPosition = project(data.view.x, data.view.y);

  if (minimized) {
    return (
      <Tooltip title={t("tooltip_show_workspace_overview")}>
        <IconButton
          aria-label={t("tooltip_show_workspace_overview")}
          onClick={onToggle}
          sx={{
            position: "absolute",
            right: 16,
            bottom: 16,
            bgcolor: "background.paper",
            border: 1,
            borderColor: "divider",
            boxShadow: 2,
            zIndex: 5,
          }}
        >
          <MapOutlined />
        </IconButton>
      </Tooltip>
    );
  }

  return (
    <Box
      aria-label={t("workspace_overview")}
      sx={{
        position: "absolute",
        right: 16,
        bottom: 16,
        width,
        height,
        bgcolor: "rgba(255, 255, 255, 0.88)",
        border: 1,
        borderColor: "divider",
        borderRadius: 1,
        boxShadow: 2,
        overflow: "hidden",
        zIndex: 5,
      }}
    >
      <Tooltip title={t("tooltip_minimize_workspace_overview")}>
        <IconButton
          aria-label={t("tooltip_minimize_workspace_overview")}
          onClick={onToggle}
          size="small"
          sx={{ position: "absolute", top: 2, right: 2, zIndex: 1 }}
        >
          <Close fontSize="small" />
        </IconButton>
      </Tooltip>
      <svg width={width} height={height} aria-hidden="true">
        {data.blocks.map((block, index) => {
          const position = project(block.x, block.y);
          return (
            <rect
              key={`${block.x}-${block.y}-${index}`}
              x={position.x}
              y={position.y}
              width={Math.max(2, block.width * scale)}
              height={Math.max(2, block.height * scale)}
              fill="#5c6bc0"
              rx={1}
            />
          );
        })}
        <rect
          x={viewPosition.x}
          y={viewPosition.y}
          width={data.view.width * scale}
          height={data.view.height * scale}
          fill="rgba(66, 165, 245, 0.12)"
          stroke="#1976d2"
          strokeWidth={1.5}
        />
      </svg>
    </Box>
  );
};

const BlocklyEditor = () => {
  const { t } = useTranslation();
  const blocklyDiv = useRef<HTMLDivElement>(null);
  const workspace = useRef<Blockly.WorkspaceSvg | null>(null);
  const [blocklyWorkspace, setBlocklyWorkspace] = useState<Blockly.WorkspaceSvg | null>(null);
  const isMobile = useMediaQuery("(max-width:600px)");
  const [isMinimapMinimized, setIsMinimapMinimized] = useState(isMobile);
  const [isRunning, setIsRunning] = useState(false);
  const [showFileDialog, setShowFileDialog] = useState(false);
  const [connectionDialogAction, setConnectionDialogAction] = useState<"run" | "upload" | null>(
    null,
  );
  const [connectionDialogInitialMode, setConnectionDialogInitialMode] = useState<
    ConnectionMode | undefined
  >(undefined);
  const [isConnecting, setIsConnecting] = useState(false);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [uploadToast, setUploadToast] = useState<{
    severity: "success" | "error";
    message: string;
  } | null>(null);
  const shouldStopRef = useRef(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isWorkspaceEmpty, setIsWorkspaceEmpty] = useState(false);
  const [isFlyoutOpen, setIsFlyoutOpen] = useState(false);
  const [deletedFile, setDeletedFile] = useState<{
    file: AppFile;
    wasOpen: boolean;
  } | null>(null);
  const [arduinoExport, setArduinoExport] = useState<{ code: string; filename: string } | null>(
    null,
  );

  // Subscribe to store
  const ip = useAppStore((state) => state.ip);
  const files = useAppStore((state) => state.files);
  const exportFile = useAppStore((state) => state.exportFile);
  const tabs = useAppStore((state) => state.tabs);
  const activeTabId = useAppStore((state) => state.activeTabId);
  const getActiveFile = useAppStore((state) => state.getActiveFile);
  const updateFile = useAppStore((state) => state.updateFile);
  const openTab = useAppStore((state) => state.openTab);
  const closeTab = useAppStore((state) => state.closeTab);
  const setActiveTab = useAppStore((state) => state.setActiveTab);
  const createFile = useAppStore((state) => state.createFile);
  const getFile = useAppStore((state) => state.getFile);
  const deleteFile = useAppStore((state) => state.deleteFile);
  const restoreFile = useAppStore((state) => state.restoreFile);
  const queueSend = useAppStore((state) => state.queueSend);
  const connectDevice = useAppStore((state) => state.connectDevice);
  const ensureDeviceConnection = useAppStore((state) => state.ensureDeviceConnection);
  const connectionStatus = useAppStore((state) => state.connectionStatus);
  const connectionType = useAppStore((state) => state.connectionType);
  const serialPort = useAppStore((state) => state.serialPort);
  const setShowSettings = useAppStore((state) => state.setShowSettings);
  const init = useAppStore((state) => state.init);
  const doPing = useAppStore((state) => state.doPing);
  const setShowPreview = useAppStore((state) => state.setShowPreview);
  const showPreview = useAppStore((state) => state.showPreview);
  const resetSimulator = useAppStore((state) => state.resetSimulator);
  const setSimulatorPixelColor = useAppStore((state) => state.setSimulatorPixelColor);
  const setSimulatorColor = useAppStore((state) => state.setSimulatorColor);
  const simulatorShow = useAppStore((state) => state.simulatorShow);
  const clearSimulator = useAppStore((state) => state.clearSimulator);
  const simulatorRunRequested = useAppStore((state) => state.simulatorRunRequested);
  const simulatorStopRequested = useAppStore((state) => state.simulatorStopRequested);
  const clearSimulatorRunRequest = useAppStore((state) => state.clearSimulatorRunRequest);
  const clearSimulatorStopRequest = useAppStore((state) => state.clearSimulatorStopRequest);
  const run = useAppStore((state) => state.run);
  const stop = useAppStore((state) => state.stop);
  const setSimulatorVariables = useAppStore((state) => state.setSimulatorVariables);
  const deviceStripConfig = useAppStore((state) => state.deviceStripConfig);
  const getActiveSimulatorLayout = useAppStore((state) => state.getActiveSimulatorLayout);

  const handleSimulateRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    if (isMobile) setIsMinimapMinimized(true);
  }, [isMobile]);

  // Initialize Blockly workspace
  useEffect(() => {
    if (blocklyDiv.current && !workspace.current) {
      workspace.current = Blockly.inject(blocklyDiv.current, {
        toolbox: toolboxXmlString,
        grid: {
          spacing: 20,
          length: 3,
          colour: "#ccc",
          snap: true,
        },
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
      });
      setBlocklyWorkspace(workspace.current);
      ensurePixelCountVariables(workspace.current);
      updateBuiltInPixelVariableAssignments(workspace.current);

      // Add change listener to auto-save
      workspace.current.addChangeListener(() => {
        if (workspace.current) {
          updateBuiltInPixelVariableAssignments(workspace.current);
          setIsWorkspaceEmpty(workspace.current.getTopBlocks(false).length === 0);
          setIsFlyoutOpen(Boolean(workspace.current.getFlyout()?.isVisible()));
        }
        const activeFile = getActiveFile();
        if (activeFile && workspace.current) {
          const state = Blockly.serialization.workspaces.save(workspace.current);
          updateFile(activeFile.id, state);
        }
      });
    }

    return () => {
      // Editor unmounts when the landing screen opens: stop a running simulation.
      shouldStopRef.current = true;
      if (workspace.current) {
        workspace.current.dispose();
        workspace.current = null;
        setBlocklyWorkspace(null);
      }
    };
  }, []);

  // Blockly only listens to window resizes; the simulator panel also changes our size.
  useEffect(() => {
    const div = blocklyDiv.current;
    if (!div || !blocklyWorkspace || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => Blockly.svgResize(blocklyWorkspace));
    observer.observe(div);
    return () => observer.disconnect();
  }, [blocklyWorkspace]);

  useEffect(() => {
    init();
    setTimeout(() => {
      doPing();
    }, 1000);
  }, [init, doPing]);

  // Open first file on mount if no tabs are open
  useEffect(() => {
    if (tabs.length === 0 && files.length > 0) {
      openTab(files[0].id);
    }
  }, [tabs.length, files.length, openTab]);

  useEffect(() => {
    const activeFile = getActiveFile();
    if (!workspace.current || !activeFile) return;

    // A different program is open: stop a running simulation and clear its LEDs/variables.
    shouldStopRef.current = true;
    resetSimulator();

    try {
      // Clear workspace first
      workspace.current.clear();

      // Load content if it exists
      if (activeFile.content) {
        console.log("Loading content into workspace:", activeFile.name);
        Blockly.serialization.workspaces.load(activeFile.content, workspace.current);
      }
      ensurePixelCountVariables(workspace.current);
      updateBuiltInPixelVariableAssignments(workspace.current);
      workspace.current.setScale(1);
      scrollToBlocks(workspace.current);
      setIsWorkspaceEmpty(workspace.current.getTopBlocks(false).length === 0);
    } catch (error) {
      console.error("Error loading workspace:", error);
    }
  }, [activeTabId]); // Changed from [getActiveFile] to [activeTabId]

  const handleStop = () => {
    shouldStopRef.current = true;
    console.log("Stop requested");
  };

  const exportArduino = () => {
    if (!workspace.current) return;
    const filename = sketchFilename(getActiveFile()?.name ?? "program");
    const code = generateArduinoSketch(workspace.current, deviceStripConfig);
    setArduinoExport({ code, filename });
  };

  const uploadCode = async () => {
    const code = workspaceToDeviceCode(workspace.current!, deviceStripConfig.pixelCount);
    try {
      await queueSend({ cmd: "saveJS", code, id: 1 });
      setUploadToast({ severity: "success", message: t("upload_success") });
    } catch (error: unknown) {
      console.error("Upload error:", error);
      setUploadToast({
        severity: "error",
        message: t("upload_failed", {
          error: error instanceof Error ? error.message : String(error),
        }),
      });
    }
  };

  const startDeviceAction = async (action: "run" | "upload") => {
    setConnectionError(null);
    if (connectionStatus === "connected" || (await ensureDeviceConnection())) {
      if (action === "run") {
        await handleRun();
      } else {
        await uploadCode();
      }
      return;
    }
    setConnectionDialogInitialMode(undefined);
    setConnectionDialogAction(action);
  };

  const startDeviceActionWithMode = async (action: "run" | "upload", mode: ConnectionMode) => {
    setConnectionError(null);
    try {
      if (mode === "websocket") {
        if (!ip) {
          setConnectionDialogInitialMode("websocket");
          setConnectionDialogAction(action);
          return;
        }
        await connectDevice({ mode: "websocket" });
      } else if (isNativeSerialAvailable()) {
        if (!serialPort) {
          setConnectionDialogInitialMode("serial");
          setConnectionDialogAction(action);
          return;
        }
        await connectDevice({ mode: "serial", path: serialPort });
      } else {
        const port = await requestWebSerialPort();
        await connectDevice({ mode: "serial", port });
      }

      if (action === "run") {
        await handleRun();
      } else {
        await uploadCode();
      }
    } catch (error: unknown) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "AbortError") return;
      setConnectionError(error instanceof Error ? error.message : String(error));
      setConnectionDialogInitialMode(mode);
      setConnectionDialogAction(action);
    }
  };

  const startRun = () => {
    void startDeviceAction("run");
  };

  const handleRun = async () => {
    try {
      shouldStopRef.current = false;
      setIsRunning(true);
      run();

      const code = prependPixelCountVariables(
        javascriptGenerator.workspaceToCode(workspace.current!),
        deviceStripConfig.pixelCount,
      );

      await runGeneratedProgram({
        code,
        apis: createDeviceHost(queueSend, {
          get stopped() {
            return shouldStopRef.current;
          },
        }),
      });
    } catch (error: unknown) {
      console.error("Execution error:", error);
    } finally {
      setIsRunning(false);
      stop();
    }
  };

  const handleSimulate = async () => {
    try {
      shouldStopRef.current = false;
      setIsRunning(true);
      run();
      resetSimulator();
      setShowPreview(true);

      const code = prependPixelCountVariables(
        javascriptGenerator.workspaceToCode(workspace.current!),
        getActiveSimulatorLayout()?.pixelCount ?? 64,
      );

      // Only the kid's own variables, not generator helpers like i_inc.
      const allVarNames = getUserVariableNames(code);

      let syncFnRef: (() => Record<string, unknown>) | null = null;
      const registerSync = (fn: () => Record<string, unknown>) => {
        syncFnRef = fn;
      };
      // The program calls this before every block; updating the store each time would
      // overflow React's update limit in tight loops (e.g. 64 set-pixel calls without a
      // delay). So update the variable table at most once per frame, with the latest values.
      let flushScheduled = false;
      const flushVars = () => {
        if (flushScheduled) return;
        flushScheduled = true;
        requestAnimationFrame(() => {
          flushScheduled = false;
          // A stopped run (e.g. after switching files) must not refill the cleared table.
          if (syncFnRef && !shouldStopRef.current) setSimulatorVariables(syncFnRef());
        });
      };

      const apis = createSimulatorHost(
        {
          setSimulatorPixelColor,
          setSimulatorColor,
          clearSimulator,
          simulatorShow,
        },
        {
          get stopped() {
            return shouldStopRef.current;
          },
        },
        flushVars,
      );
      apis.registerSync = registerSync;

      const prelude =
        allVarNames.length > 0
          ? `const __syncVars = () => ({ ${allVarNames.map((n) => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(", ")} }); registerSync(__syncVars);\n`
          : "";

      await runGeneratedProgram({ code, apis, prelude });
      flushVars();
    } catch (error: unknown) {
      console.error("Simulation error:", error);
    } finally {
      setIsRunning(false);
      stop();
    }
  };

  handleSimulateRef.current = handleSimulate;

  useEffect(() => {
    if (simulatorRunRequested > 0 && !isRunning) {
      clearSimulatorRunRequest();
      handleSimulateRef.current?.();
    }
  }, [simulatorRunRequested, isRunning, clearSimulatorRunRequest]);

  useEffect(() => {
    if (simulatorStopRequested > 0) {
      clearSimulatorStopRequest();
      shouldStopRef.current = true;
    }
  }, [simulatorStopRequested, clearSimulatorStopRequest]);

  const handleConnectionChoice = async (choice: ConnectionChoice) => {
    const action = connectionDialogAction;
    setIsConnecting(true);
    setConnectionError(null);
    try {
      await connectDevice(choice);
      if (action === "upload") {
        await uploadCode();
      } else if (action === "run") {
        await handleRun();
      }
      setConnectionDialogAction(null);
      setConnectionDialogInitialMode(undefined);
    } catch (error: unknown) {
      console.error("Connection error:", error);
      setConnectionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsConnecting(false);
    }
  };

  const handleNewFile = () => {
    const fileId = createFile(t("untitled_file", { number: files.length + 1 }));
    openTab(fileId);
  };

  const handleOpenFile = (fileId: string) => {
    openTab(fileId);
    setShowFileDialog(false);
  };

  const handleDeleteFile = (fileId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    // Delete right away and offer undo instead of asking first.
    const file = getFile(fileId);
    if (!file) return;
    const wasOpen = tabs.some((tab) => tab.fileId === fileId);
    deleteFile(fileId);
    setDeletedFile({ file, wasOpen });
  };

  const undoDelete = () => {
    if (!deletedFile) return;
    restoreFile(deletedFile.file);
    if (deletedFile.wasOpen) openTab(deletedFile.file.id);
    setDeletedFile(null);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const file = e.dataTransfer.files[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".json")) {
      console.warn("Only JSON files are supported");
      return;
    }

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // Use filename (without .json) as file name in store
      const fileName = file.name.replace(/\.json$/i, "");
      const fileId = useAppStore.getState().importFile({
        name: fileName,
        content: data.content ?? data,
      });

      console.log("Imported file:", fileName, fileId);
    } catch (err) {
      console.error("Failed to import JSON:", err);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(true);
  };
  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
  };

  // Not being connected is normal (the simulator needs no device), so it stays neutral grey.
  const getStatusColor = (status: string) => {
    switch (status) {
      case "connected":
        return "success";
      case "checking":
        return "warning";
      default:
        return "default";
    }
  };
  const connectionTarget =
    connectionType === "serial" ? serialPort || t("upload_via_serial") : ip || "";
  const isConnectedOrChecking = connectionStatus === "connected" || connectionStatus === "checking";
  const statusLabel = isConnectedOrChecking
    ? `${connectionTarget} • ${t(`connection_status_${connectionStatus}`)}`
    : t("not_connected");
  const statusTooltip = connectionTarget
    ? `${connectionTarget} • ${t(`connection_status_${connectionStatus}`)}`
    : t("no_ip_address_configured");

  return (
    <Box
      flex={1}
      display="flex"
      flexDirection="column"
      onDragOver={(e) => {
        e.preventDefault();
        handleDragOver(e);
      }}
      onDrop={(e) => {
        e.preventDefault();
        handleDrop(e);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        handleDragLeave(e);
      }}
    >
      {isDragOver && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            bgcolor: "rgba(0, 0, 0, 0.5)",
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "white",
            fontSize: "1.5rem",
            pointerEvents: "none", // allow drop
          }}
        >
          {t("drop_json_to_import")}
        </Box>
      )}
      <Box
        display="flex"
        alignItems="center"
        gap={1}
        sx={{ minWidth: 0, px: isMobile ? 1 : 1.5, py: 1 }}
      >
        <Box display="flex" alignItems="center" gap={1} sx={{ minWidth: 0 }}>
          <Tooltip title={t("tooltip_home")}>
            <IconButton
              aria-label={t("tooltip_home")}
              onClick={() => useAppStore.getState().setShowLanding(true)}
            >
              <Home />
            </IconButton>
          </Tooltip>
          {!isRunning && (
            <Tooltip title={t("tooltip_simulate")}>
              {isMobile ? (
                <Button
                  aria-label={t("tooltip_simulate")}
                  onClick={handleSimulate}
                  color="secondary"
                  variant="outlined"
                  sx={{ minWidth: 0, px: 1 }}
                >
                  <PlayCircleOutline />
                </Button>
              ) : (
                <Button
                  onClick={handleSimulate}
                  color="secondary"
                  disabled={isRunning}
                  startIcon={<PlayCircleOutline />}
                  variant="outlined"
                >
                  {t("simulate")}
                </Button>
              )}
            </Tooltip>
          )}
          {!isRunning && (
            <DeviceActionButton
              connectionType={connectionType}
              disabled={isRunning}
              ip={ip}
              label={t("run")}
              menuAriaLabel={`${t("tooltip_choose_connection")} (${t("run")})`}
              onClick={startRun}
              onSelectMode={(mode) => void startDeviceActionWithMode("run", mode)}
              serialPort={serialPort}
              startIcon={<PlayArrow />}
              tooltip={t("tooltip_run")}
              compact={isMobile}
            />
          )}
          {isRunning && (
            <Tooltip title={t("tooltip_stop")}>
              <Button onClick={handleStop} color="error" startIcon={<Stop />} variant="outlined">
                {t("stop")}
              </Button>
            </Tooltip>
          )}
          {!isRunning && (
            <DeviceActionButton
              connectionType={connectionType}
              ip={ip}
              label={t("upload")}
              menuAriaLabel={`${t("tooltip_choose_connection")} (${t("upload")})`}
              onClick={() => void startDeviceAction("upload")}
              onExportArduino={exportArduino}
              onSelectMode={(mode) => void startDeviceActionWithMode("upload", mode)}
              serialPort={serialPort}
              startIcon={<UploadFile />}
              tooltip={t("tooltip_upload")}
              compact={isMobile}
            />
          )}
        </Box>
        <Box flex={1} />
        <Box display={"flex"} alignItems="center" gap={isMobile ? 0.5 : 2}>
          <Tooltip title={statusTooltip}>
            {isMobile ? (
              <IconButton
                aria-label={statusLabel}
                onClick={() => setShowSettings(true)}
                size="small"
                color={
                  getStatusColor(connectionStatus) === "default"
                    ? "default"
                    : (getStatusColor(connectionStatus) as "success" | "warning")
                }
              >
                <Circle sx={{ fontSize: 14 }} />
              </IconButton>
            ) : (
              <Chip
                icon={<Circle sx={{ fontSize: 12 }} />}
                label={statusLabel}
                color={getStatusColor(connectionStatus)}
                onClick={() => setShowSettings(true)}
                size="small"
                variant={isConnectedOrChecking ? "filled" : "outlined"}
              />
            )}
          </Tooltip>
          <Tooltip title={t("tooltip_settings")}>
            <IconButton
              aria-label={t("tooltip_settings")}
              onClick={() => setShowSettings(true)}
              size="small"
            >
              <Settings />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Tab Bar */}
      <Box display="flex" alignItems="center" borderBottom={1} borderColor="divider">
        <EditorTabBar
          tabs={tabs}
          activeTabId={activeTabId}
          getFile={getFile}
          onTabChange={setActiveTab}
          onCloseTab={closeTab}
          onNewFile={handleNewFile}
          onOpenFileDialog={() => setShowFileDialog(true)}
          onExportTab={(tabId) => {
            const data = exportFile(tabId);
            if (data) {
              downloadJSON(data, `${data.name}.json`);
            }
          }}
        />
      </Box>

      <Snackbar
        open={deletedFile !== null}
        autoHideDuration={8000}
        onClose={(_, reason) => {
          if (reason !== "clickaway") setDeletedFile(null);
        }}
        message={deletedFile ? t("file_deleted", { name: deletedFile.file.name }) : ""}
        action={
          <Button color="inherit" size="small" onClick={undoDelete}>
            {t("undo")}
          </Button>
        }
      />
      <Snackbar
        open={uploadToast !== null}
        autoHideDuration={uploadToast?.severity === "error" ? 8000 : 3000}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        onClose={(_, reason) => {
          if (reason !== "clickaway") setUploadToast(null);
        }}
      >
        {uploadToast ? (
          <Alert
            severity={uploadToast.severity}
            variant="filled"
            onClose={() => setUploadToast(null)}
            sx={{ width: "100%" }}
          >
            {uploadToast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
      <FileBrowserDialog
        open={showFileDialog}
        files={files}
        onClose={() => setShowFileDialog(false)}
        onOpenFile={handleOpenFile}
        onDeleteFile={handleDeleteFile}
      />
      <ArduinoExportDialog
        code={arduinoExport?.code ?? ""}
        filename={arduinoExport?.filename ?? "program.ino"}
        onClose={() => setArduinoExport(null)}
        onDownload={() => {
          if (!arduinoExport) return;
          downloadText(arduinoExport.code, arduinoExport.filename);
        }}
        open={arduinoExport !== null}
      />
      <UploadDialog
        open={connectionDialogAction !== null}
        ip={ip}
        initialMode={connectionDialogInitialMode}
        confirmLabel={t(connectionDialogAction === "run" ? "run" : "upload")}
        uploading={isConnecting}
        error={connectionError}
        onClose={() => {
          if (!isConnecting) {
            setConnectionDialogAction(null);
            setConnectionDialogInitialMode(undefined);
          }
        }}
        onConfirm={handleConnectionChoice}
      />

      <Box
        flex={1}
        display="flex"
        flexDirection={isMobile ? "column" : "row"}
        style={{ minHeight: 0 }}
      >
        <Box
          flex={1}
          position="relative"
          style={{ minHeight: 0, minWidth: 0 }}
          sx={{
            "& .blocklyScrollbarHorizontal, & .blocklyScrollbarVertical": {
              display: "none",
            },
          }}
        >
          <Box ref={blocklyDiv} height="100%" />
          {isWorkspaceEmpty && !isFlyoutOpen && !isDragOver && (
            <Box
              sx={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
                pl: isMobile ? 14 : 20,
                pr: 2,
              }}
            >
              <Box sx={{ maxWidth: 360, textAlign: "center", color: "text.secondary" }}>
                <Typography variant="h6" gutterBottom>
                  {t("empty_workspace_title")}
                </Typography>
                <Typography variant="body2" sx={{ mb: 2 }}>
                  {t("empty_workspace_hint")}
                </Typography>
                <Button
                  variant="outlined"
                  sx={{ pointerEvents: "auto" }}
                  onClick={() => setShowFileDialog(true)}
                >
                  {t("load_example")}
                </Button>
              </Box>
            </Box>
          )}
          {blocklyWorkspace && !isWorkspaceEmpty && (
            <WorkspaceMinimap
              workspace={blocklyWorkspace}
              minimized={isMinimapMinimized}
              onToggle={() => setIsMinimapMinimized((minimized) => !minimized)}
            />
          )}
        </Box>
        {showPreview && (
          <Box
            sx={
              isMobile
                ? { height: "45%", flexShrink: 0, borderTop: 1, borderColor: "divider" }
                : { width: 380, flexShrink: 0, borderLeft: 1, borderColor: "divider" }
            }
          >
            <Preview compact={isMobile} />
          </Box>
        )}
      </Box>
    </Box>
  );
};

export default BlocklyEditor;
