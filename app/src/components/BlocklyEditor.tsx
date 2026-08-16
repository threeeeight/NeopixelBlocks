import { useEffect, useRef, useState } from "react";
import Blockly, { ensurePixelCountVariables, PIXEL_COUNT_VARIABLES } from "./blockly/Blockly";
import "./blockly/generator";
import { javascriptGenerator } from "blockly/javascript";
import { prependPixelCountVariables, setUploadMode } from "./blockly/generator";
import "blockly/blocks";
import {
  Circle,
  Close,
  MapOutlined,
  PlayArrow,
  PlayCircleOutline,
  Settings,
  Stop,
  UploadFile,
} from "@mui/icons-material";

import { Box, Button, Chip, IconButton, Tooltip, useMediaQuery } from "@mui/material";
import { useTranslation } from "react-i18next";
import { requestWebSerialPort } from "../serialUpload";
import useAppStore from "../stores/app";
import {
  type ConnectionChoice,
  type ConnectionMode,
  isNativeSerialAvailable,
} from "../utils/connectionModes";
import { downloadJSON } from "../utils/download";
import toolboxXmlString from "./blockly/toolbox";
import DeviceActionButton from "./DeviceActionButton";
import EditorTabBar from "./EditorTabBar";
import FileBrowserDialog from "./FileBrowserDialog";
import UploadDialog from "./UploadDialog";

const updateBuiltInPixelVariableAssignments = (workspace: Blockly.WorkspaceSvg) => {
  workspace.getAllBlocks(false).forEach((block) => {
    if (block.type !== "variables_set" && block.type !== "math_change") return;

    const variable = workspace.getVariableById(block.getFieldValue("VAR"));
    const isBuiltIn = variable
      ? PIXEL_COUNT_VARIABLES.includes(variable.getName() as (typeof PIXEL_COUNT_VARIABLES)[number])
      : false;
    block.setWarningText(
      isBuiltIn ? `${variable?.getName()} is set automatically; assignments are ignored.` : null,
    );
  });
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
  const blocklyDiv = useRef(null);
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
  const shouldStopRef = useRef(false);
  const [isDragOver, setIsDragOver] = useState(false);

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
        }
        const activeFile = getActiveFile();
        if (activeFile && workspace.current) {
          const state = Blockly.serialization.workspaces.save(workspace.current);
          updateFile(activeFile.id, state);
        }
      });
    }

    return () => {
      if (workspace.current) {
        workspace.current.dispose();
        workspace.current = null;
        setBlocklyWorkspace(null);
      }
    };
  }, []);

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
      workspace.current.scroll(0, 0);
    } catch (error) {
      console.error("Error loading workspace:", error);
    }
  }, [activeTabId]); // Changed from [getActiveFile] to [activeTabId]

  const handleStop = () => {
    shouldStopRef.current = true;
    console.log("Stop requested");
  };

  const uploadCode = async () => {
    setUploadMode(true);
    try {
      const code = prependPixelCountVariables(
        javascriptGenerator.workspaceToCode(workspace.current!),
        deviceStripConfig.pixelCount,
      );
      await queueSend({ cmd: "saveJS", code, id: 1 });
    } finally {
      setUploadMode(false);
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
      console.log(code);

      // Non-blocking delay that checks for stop
      const delay = (ms: number) => {
        return new Promise<void>((resolve, reject) => {
          const checkInterval = 50;
          let elapsed = 0;

          const interval = setInterval(() => {
            if (shouldStopRef.current) {
              clearInterval(interval);
              reject(new Error("Stopped by user"));
              return;
            }

            elapsed += checkInterval;
            if (elapsed >= ms) {
              clearInterval(interval);
              resolve();
            }
          }, checkInterval);
        });
      };

      const mockFunctions = {
        setPixelColor: async (index: number, r: number, g: number, b: number) => {
          if (shouldStopRef.current) throw new Error("Stopped by user");
          console.log(`Set pixel ${index} to RGB(${r},${g},${b})`);
          await queueSend({ cmd: "setPixelColor", index, r, g, b });
        },
        setAllPixelColor: async (r: number, g: number, b: number) => {
          if (shouldStopRef.current) throw new Error("Stopped by user");
          console.log(`Set all pixel to RGB(${r},${g},${b})`);
          await queueSend({ cmd: "setColor", r, g, b });
        },
        clear: async () => {
          if (shouldStopRef.current) throw new Error("Stopped by user");
          console.log("Cleared all pixels");
          await queueSend({ cmd: "clear" });
        },
        show: async () => {
          if (shouldStopRef.current) throw new Error("Stopped by user");
          console.log("Displayed pixels");
          await queueSend({ cmd: "show" });
        },
        delay: delay,
      };

      console.log("Generated code:", code);

      const asyncCode = `(async function() {\n${code}\n})()`;

      await new Function(
        "setPixelColor",
        "setColor",
        "clear",
        "show",
        "delay",
        `return ${asyncCode}`,
      )(
        mockFunctions.setPixelColor,
        mockFunctions.setAllPixelColor,
        mockFunctions.clear,
        mockFunctions.show,
        mockFunctions.delay,
      );

      console.log("Execution completed");
    } catch (error: any) {
      if (error.message === "Stopped by user") {
        console.log("Execution stopped by user");
      } else {
        console.error("Execution error:", error);
      }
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

      // Collect all variable names: from Blockly workspace and from generated code (e.g. loop vars)
      const varNamesFromWorkspace =
        workspace
          .current!.getVariableMap()
          .getAllVariables()
          .map((v) => v.getName()) ?? [];
      const varNamesFromCode = [...code.matchAll(/(?:^|\s)(?:var|let|const)\s+(\w+)/g)].map(
        (m) => m[1],
      );
      const allVarNames = Array.from(
        new Set([...varNamesFromWorkspace, ...varNamesFromCode]),
      ).filter((n) => !n.startsWith("__")); // exclude our internals

      let syncFnRef: (() => Record<string, unknown>) | null = null;
      const registerSync = (fn: () => Record<string, unknown>) => {
        syncFnRef = fn;
      };
      const flushVars = () => {
        if (syncFnRef) setSimulatorVariables(syncFnRef());
      };

      const delay = (ms: number) => {
        return new Promise<void>((resolve, reject) => {
          const checkInterval = 50;
          let elapsed = 0;
          const interval = setInterval(() => {
            if (shouldStopRef.current) {
              clearInterval(interval);
              reject(new Error("Stopped by user"));
              return;
            }
            elapsed += checkInterval;
            if (elapsed >= ms) {
              clearInterval(interval);
              resolve();
            }
          }, checkInterval);
        });
      };

      const mockFunctions = {
        setPixelColor: async (index: number, r: number, g: number, b: number) => {
          flushVars();
          if (shouldStopRef.current) throw new Error("Stopped by user");
          setSimulatorPixelColor(index, r, g, b);
        },
        setAllPixelColor: async (r: number, g: number, b: number) => {
          flushVars();
          if (shouldStopRef.current) throw new Error("Stopped by user");
          setSimulatorColor(r, g, b);
        },
        clear: async () => {
          flushVars();
          if (shouldStopRef.current) throw new Error("Stopped by user");
          clearSimulator();
        },
        show: async () => {
          flushVars();
          if (shouldStopRef.current) throw new Error("Stopped by user");
          simulatorShow();
        },
        delay: async (ms: number) => {
          flushVars();
          await delay(ms);
        },
      };

      const syncVarsBody =
        allVarNames.length > 0
          ? `const __syncVars = () => ({ ${allVarNames.map((n) => `${n}: typeof ${n} !== 'undefined' ? ${n} : undefined`).join(", ")} }); registerSync(__syncVars);\n`
          : "";

      const asyncCode = `(async function() {\n${syncVarsBody}${code}\n})()`;

      await new Function(
        "setPixelColor",
        "setColor",
        "clear",
        "show",
        "delay",
        "registerSync",
        `return ${asyncCode}`,
      )(
        mockFunctions.setPixelColor,
        mockFunctions.setAllPixelColor,
        mockFunctions.clear,
        mockFunctions.show,
        mockFunctions.delay,
        registerSync,
      );

      flushVars(); // final snapshot
      console.log("Simulation completed");
    } catch (error: any) {
      if (error?.message === "Stopped by user") {
        console.log("Simulation stopped by user");
      } else {
        console.error("Simulation error:", error);
      }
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
    const fileId = createFile(`Untitled ${files.length + 1}`);
    openTab(fileId);
  };

  const handleOpenFile = (fileId: string) => {
    openTab(fileId);
    setShowFileDialog(false);
  };

  const handleDeleteFile = (fileId: string, event: React.MouseEvent) => {
    event.stopPropagation();
    if (confirm("Are you sure you want to delete this file?")) {
      deleteFile(fileId);
    }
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "connected":
        return "success";
      case "disconnected":
        return "error";
      case "checking":
        return "warning";
    }
  };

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
          Drop JSON file to import
        </Box>
      )}
      <Box display="flex" alignItems="center" gap={1}>
        <Box display="flex" alignItems="center" gap={1}>
          {!isRunning && (
            <Tooltip title={t("tooltip_simulate")}>
              <Button
                onClick={handleSimulate}
                color="secondary"
                disabled={isRunning}
                startIcon={<PlayCircleOutline />}
                variant="outlined"
              >
                {t("simulate")}
              </Button>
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
              onSelectMode={(mode) => void startDeviceActionWithMode("upload", mode)}
              serialPort={serialPort}
              startIcon={<UploadFile />}
              tooltip={t("tooltip_upload")}
            />
          )}
        </Box>
        <Box flex={1} />
        <Box display={"flex"} alignItems="center" gap={2}>
          <Chip
            icon={<Circle sx={{ fontSize: 12 }} />}
            label={`${
              connectionType === "serial"
                ? serialPort || t("upload_via_serial")
                : ip || t("no_ip_address_configured")
            } • ${t(`connection_status_${connectionStatus}`)}`}
            color={getStatusColor(connectionStatus)}
            onClick={() => setShowSettings(true)}
            size="small"
          />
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

      <FileBrowserDialog
        open={showFileDialog}
        files={files}
        onClose={() => setShowFileDialog(false)}
        onOpenFile={handleOpenFile}
        onDeleteFile={handleDeleteFile}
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
        position="relative"
        style={{ minHeight: 0 }}
        sx={{
          "& .blocklyScrollbarHorizontal, & .blocklyScrollbarVertical": {
            display: "none",
          },
        }}
      >
        <Box ref={blocklyDiv} height="100%" />
        {blocklyWorkspace && (
          <WorkspaceMinimap
            workspace={blocklyWorkspace}
            minimized={isMinimapMinimized}
            onToggle={() => setIsMinimapMinimized((minimized) => !minimized)}
          />
        )}
      </Box>
    </Box>
  );
};

export default BlocklyEditor;
