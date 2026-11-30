import { Add, Delete, Download, Upload, Usb, Wifi } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  FormControl,
  IconButton,
  InputLabel,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Radio,
  Select,
  Tab,
  Tabs,
  Typography,
  useMediaQuery,
} from "@mui/material";
import TextField from "@mui/material/TextField";
import * as React from "react";
import { useTranslation } from "react-i18next";
import {
  listNativeSerialPorts,
  type NativeSerialPort,
  requestWebSerialPort,
} from "../serialUpload";
import type { SimulatorLayout } from "../stores/app";
import useAppStore from "../stores/app";
import {
  type ConnectionChoice,
  type ConnectionMode,
  getAvailableConnectionModes,
  isNativeSerialAvailable,
  serialUnavailableReason,
} from "../utils/connectionModes";
import DeviceActionButton from "./DeviceActionButton";
import UploadDialog from "./UploadDialog";
import DialogTitleWithClose from "./utils/DialogTitleWithClose";

const LAYOUT_LABELS: Record<SimulatorLayout, string> = {
  line: "Line",
  matrix: "Matrix",
  ring: "Ring",
};

const Settings: React.FC = () => {
  const ip = useAppStore((state) => state.ip);
  const setIp = useAppStore((state) => state.setIp);
  const connectionStatus = useAppStore((state) => state.connectionStatus);
  const connectionType = useAppStore((state) => state.connectionType);
  const serialPort = useAppStore((state) => state.serialPort);
  const connectDevice = useAppStore((state) => state.connectDevice);
  const ensureDeviceConnection = useAppStore((state) => state.ensureDeviceConnection);
  const simulatorLayouts = useAppStore((state) => state.simulatorLayouts) ?? [];
  const activeSimulatorLayoutId = useAppStore((state) => state.activeSimulatorLayoutId);
  const setActiveSimulatorLayout = useAppStore((state) => state.setActiveSimulatorLayout);
  const addSimulatorLayout = useAppStore((state) => state.addSimulatorLayout);
  const updateSimulatorLayout = useAppStore((state) => state.updateSimulatorLayout);
  const removeSimulatorLayout = useAppStore((state) => state.removeSimulatorLayout);
  const deviceStripConfig = useAppStore((state) => state.deviceStripConfig);
  const deviceStripConfigStatus = useAppStore((state) => state.deviceStripConfigStatus);
  const deviceStripConfigError = useAppStore((state) => state.deviceStripConfigError);
  const fetchDeviceStripConfig = useAppStore((state) => state.fetchDeviceStripConfig);
  const applyDeviceStripConfig = useAppStore((state) => state.applyDeviceStripConfig);
  const syncActiveSimulatorLayoutToDevice = useAppStore(
    (state) => state.syncActiveSimulatorLayoutToDevice,
  );
  const { t, i18n } = useTranslation();
  const isMobile = useMediaQuery("(max-width:600px)");
  const [stripConfig, setStripConfig] = React.useState(deviceStripConfig);
  const [tabValue, setTabValue] = React.useState(0);
  const [stripAction, setStripAction] = React.useState<"read" | "apply" | null>(null);
  const [stripActionMode, setStripActionMode] = React.useState<ConnectionMode | undefined>();
  const [stripActionError, setStripActionError] = React.useState<string | null>(null);
  const [isConnectingStrip, setIsConnectingStrip] = React.useState(false);
  const availableModes = getAvailableConnectionModes();
  const nativeSerial = isNativeSerialAvailable();
  const websocketAvailable = availableModes.includes("websocket");
  const serialAvailable = availableModes.includes("serial");
  const [connectionMode, setConnectionMode] = React.useState<ConnectionMode>(() =>
    availableModes.includes(connectionType) ? connectionType : (availableModes[0] ?? "websocket"),
  );
  const [serialPorts, setSerialPorts] = React.useState<NativeSerialPort[]>([]);
  const [selectedSerialPath, setSelectedSerialPath] = React.useState(serialPort ?? "");
  const [serialPortsError, setSerialPortsError] = React.useState<string | null>(null);
  const [connectionError, setConnectionError] = React.useState<string | null>(null);
  const [isConnectingSettings, setIsConnectingSettings] = React.useState(false);

  React.useEffect(() => {
    setStripConfig(deviceStripConfig);
  }, [deviceStripConfig]);

  React.useEffect(() => {
    const modes = getAvailableConnectionModes();
    if (modes.includes(connectionType)) {
      setConnectionMode(connectionType);
    }
  }, [connectionType]);

  const loadSerialPorts = React.useCallback(async () => {
    try {
      const nextPorts = await listNativeSerialPorts();
      setSerialPorts(nextPorts);
      setSelectedSerialPath((current) => {
        if (current && nextPorts.some((port) => port.path === current)) return current;
        if (serialPort && nextPorts.some((port) => port.path === serialPort)) return serialPort;
        return nextPorts[0]?.path || "";
      });
      setSerialPortsError(null);
    } catch (error) {
      setSerialPorts([]);
      setSerialPortsError(error instanceof Error ? error.message : String(error));
    }
  }, [serialPort]);

  React.useEffect(() => {
    if (tabValue !== 1 || !nativeSerial) return;
    void loadSerialPorts();
  }, [loadSerialPorts, nativeSerial, tabValue]);

  const handleAddLayout = () => {
    addSimulatorLayout({
      name: "New layout",
      type: "matrix",
      pixelCount: 64,
    });
  };

  const isSavingStripConfig = deviceStripConfigStatus === "saving";
  const isLoadingStripConfig = deviceStripConfigStatus === "loading";
  const isBusyStripConfig = isLoadingStripConfig || isSavingStripConfig || isConnectingStrip;

  const runStripAction = async (action: "read" | "apply") => {
    if (action === "read") {
      await fetchDeviceStripConfig();
      return;
    }
    await applyDeviceStripConfig(stripConfig);
  };

  const startStripAction = async (action: "read" | "apply") => {
    setStripActionError(null);
    if (await ensureDeviceConnection()) {
      await runStripAction(action);
      return;
    }
    setStripActionMode(connectionType === "serial" ? "serial" : undefined);
    setStripAction(action);
  };

  const startStripActionWithMode = async (action: "read" | "apply", mode: ConnectionMode) => {
    setStripActionError(null);
    try {
      if (mode === "websocket") {
        if (!ip) {
          setStripActionMode("websocket");
          setStripAction(action);
          return;
        }
        await connectDevice({ mode: "websocket" });
      } else if (isNativeSerialAvailable()) {
        if (!serialPort) {
          setStripActionMode("serial");
          setStripAction(action);
          return;
        }
        await connectDevice({ mode: "serial", path: serialPort });
      } else {
        const port = await requestWebSerialPort();
        await connectDevice({ mode: "serial", port });
      }
      await runStripAction(action);
    } catch (error: unknown) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "AbortError") return;
      setStripActionError(error instanceof Error ? error.message : String(error));
      setStripActionMode(mode);
      setStripAction(action);
    }
  };

  const handleStripConnectionChoice = async (choice: ConnectionChoice) => {
    const action = stripAction;
    setIsConnectingStrip(true);
    setStripActionError(null);
    try {
      await connectDevice(choice);
      setStripAction(null);
      setStripActionMode(undefined);
      if (action) await runStripAction(action);
    } catch (error: unknown) {
      setStripActionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsConnectingStrip(false);
    }
  };

  const handleLanguageChange = (language: string) => {
    localStorage.setItem("neopixel-blocks-language", language);
    void i18n.changeLanguage(language);
  };

  const canConnectSettings =
    !isConnectingSettings &&
    ((connectionMode === "websocket" && websocketAvailable) ||
      (connectionMode === "serial" &&
        serialAvailable &&
        (!nativeSerial || Boolean(selectedSerialPath))));

  const handleSettingsConnect = async () => {
    setConnectionError(null);
    setIsConnectingSettings(true);
    try {
      if (connectionMode === "websocket") {
        await connectDevice({ mode: "websocket" });
      } else if (nativeSerial) {
        if (!selectedSerialPath) return;
        await connectDevice({ mode: "serial", path: selectedSerialPath });
      } else {
        const port = await requestWebSerialPort();
        await connectDevice({ mode: "serial", port });
      }
    } catch (error: unknown) {
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotFoundError" || name === "AbortError") return;
      setConnectionError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsConnectingSettings(false);
    }
  };

  return (
    <Dialog
      open={true}
      onClose={() => useAppStore.getState().setShowSettings(false)}
      maxWidth="md"
      fullWidth
      fullScreen={isMobile}
    >
      <DialogTitleWithClose onClose={() => useAppStore.getState().setShowSettings(false)}>
        {t("settings")}
      </DialogTitleWithClose>
      <DialogContent sx={{ paddingTop: 2 }}>
        <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
          <Tabs
            value={tabValue}
            onChange={(_, newValue: number) => setTabValue(newValue)}
            aria-label="settings sections"
            variant="scrollable"
            scrollButtons="auto"
          >
            <Tab label={t("general")} id="settings-tab-0" aria-controls="settings-panel-0" />
            <Tab label={t("connection")} id="settings-tab-1" aria-controls="settings-panel-1" />
            <Tab label={t("device")} id="settings-tab-2" aria-controls="settings-panel-2" />
            <Tab label={t("simulator")} id="settings-tab-3" aria-controls="settings-panel-3" />
          </Tabs>
        </Box>

        {tabValue === 0 && (
          <FormControl fullWidth>
            <InputLabel id="language-label">{t("language")}</InputLabel>
            <Select
              labelId="language-label"
              label={t("language")}
              value={i18n.language}
              onChange={(event) => handleLanguageChange(event.target.value)}
            >
              <MenuItem value="de">Deutsch</MenuItem>
              <MenuItem value="en">English</MenuItem>
              <MenuItem value="es">Español</MenuItem>
              <MenuItem value="zh">中文</MenuItem>
            </Select>
          </FormControl>
        )}

        {tabValue === 1 && (
          <Box display="flex" flexDirection="column" gap={1}>
            <Chip
              label={t(`connection_status_${connectionStatus}`)}
              color={
                connectionStatus === "connected"
                  ? "success"
                  : connectionStatus === "disconnected"
                    ? "error"
                    : connectionStatus === "checking"
                      ? "warning"
                      : "default"
              }
              size="small"
              sx={{ alignSelf: "flex-start" }}
            />
            <List sx={{ bgcolor: "action.hover", borderRadius: 1 }}>
              <ListItemButton
                aria-label={t("upload_via_websocket")}
                selected={connectionMode === "websocket"}
                disabled={!websocketAvailable || isConnectingSettings}
                onClick={() => setConnectionMode("websocket")}
              >
                <ListItemIcon>
                  <Wifi />
                </ListItemIcon>
                <ListItemText
                  primary={t("upload_via_websocket")}
                  secondary={
                    websocketAvailable
                      ? ip || t("no_ip_address_configured")
                      : t("websocket_unavailable")
                  }
                />
              </ListItemButton>
              <ListItemButton
                aria-label={t("upload_via_serial")}
                selected={connectionMode === "serial"}
                disabled={!serialAvailable || isConnectingSettings}
                onClick={() => setConnectionMode("serial")}
              >
                <ListItemIcon>
                  <Usb />
                </ListItemIcon>
                <ListItemText
                  primary={t("upload_via_serial")}
                  secondary={
                    serialAvailable
                      ? serialPort || t("upload_serial_description")
                      : t(serialUnavailableReason())
                  }
                />
              </ListItemButton>
            </List>
            {connectionMode === "websocket" && (
              <Box display="flex" gap={1}>
                <TextField
                  label={t("ip_address")}
                  value={ip}
                  onChange={(e) => setIp(e.target.value)}
                  fullWidth
                />
                <Button
                  onClick={() => void handleSettingsConnect()}
                  variant="outlined"
                  disabled={!canConnectSettings}
                >
                  {t("reconnect")}
                </Button>
              </Box>
            )}
            {connectionMode === "serial" && nativeSerial && (
              <Box display="flex" gap={1} alignItems="center">
                <FormControl fullWidth>
                  <InputLabel id="settings-serial-port-label">{t("serial_port")}</InputLabel>
                  <Select
                    labelId="settings-serial-port-label"
                    label={t("serial_port")}
                    value={selectedSerialPath}
                    onChange={(event) => setSelectedSerialPath(event.target.value)}
                    disabled={isConnectingSettings}
                  >
                    {serialPorts.map((port) => (
                      <MenuItem key={port.path} value={port.path}>
                        {port.name === port.path ? port.path : `${port.name} (${port.path})`}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Button onClick={() => void loadSerialPorts()} disabled={isConnectingSettings}>
                  {t("refresh_serial_ports")}
                </Button>
                <Button
                  onClick={() => void handleSettingsConnect()}
                  variant="outlined"
                  disabled={!canConnectSettings}
                >
                  {t("reconnect")}
                </Button>
              </Box>
            )}
            {connectionMode === "serial" && !nativeSerial && serialAvailable && (
              <Box display="flex" gap={1} alignItems="center">
                <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                  {t("upload_serial_browser_hint")}
                </Typography>
                <Button
                  onClick={() => void handleSettingsConnect()}
                  variant="outlined"
                  disabled={!canConnectSettings}
                >
                  {t("reconnect")}
                </Button>
              </Box>
            )}
            {(connectionError || serialPortsError) && (
              <Alert severity="error">{connectionError || serialPortsError}</Alert>
            )}
          </Box>
        )}

        {tabValue === 2 && (
          <>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              Physical LED strip
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
              These settings are saved on the connected device. Applying them reinitializes and
              clears the LED strip; sketch values are used only until the device has been
              configured.
            </Typography>
            <Box display="flex" gap={1} flexWrap="wrap" sx={{ mb: 1 }}>
              <TextField
                label="GPIO pin"
                type="number"
                size="small"
                value={stripConfig.pin}
                onChange={(e) =>
                  setStripConfig((config) => ({ ...config, pin: Number(e.target.value) }))
                }
                inputProps={{ min: 0, max: 48 }}
                sx={{ width: 110 }}
              />
              <TextField
                label="Pixels"
                type="number"
                size="small"
                value={stripConfig.pixelCount}
                onChange={(e) =>
                  setStripConfig((config) => ({
                    ...config,
                    pixelCount: Number(e.target.value),
                  }))
                }
                inputProps={{ min: 1, max: 1024 }}
                sx={{ width: 100 }}
              />
              <FormControl size="small" sx={{ minWidth: 120 }}>
                <InputLabel id="color-order-label">Color order</InputLabel>
                <Select
                  labelId="color-order-label"
                  label="Color order"
                  value={stripConfig.colorOrder}
                  onChange={(e) =>
                    setStripConfig((config) => ({
                      ...config,
                      colorOrder: e.target.value as typeof config.colorOrder,
                    }))
                  }
                >
                  {["GRB", "RGB", "RBG", "GBR", "BRG", "BGR"].map((colorOrder) => (
                    <MenuItem key={colorOrder} value={colorOrder}>
                      {colorOrder}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              Color order only affects physical LEDs. Most WS2812/NeoPixel strips use GRB.
            </Typography>
            <Box display="flex" gap={1} flexWrap="wrap" sx={{ mb: 2 }}>
              <DeviceActionButton
                connectionType={connectionType}
                disabled={isBusyStripConfig}
                ip={ip}
                label={isLoadingStripConfig ? t("reading_from_device") : t("read_from_device")}
                menuAriaLabel={`${t("tooltip_choose_connection")} (${t("read_from_device")})`}
                onClick={() => void startStripAction("read")}
                onSelectMode={(mode) => void startStripActionWithMode("read", mode)}
                serialPort={serialPort}
                size="small"
                startIcon={<Download />}
                tooltip={t("read_from_device")}
                variant="outlined"
              />
              <DeviceActionButton
                connectionType={connectionType}
                disabled={isBusyStripConfig}
                ip={ip}
                label={isSavingStripConfig ? t("applying_to_device") : t("apply_to_device")}
                menuAriaLabel={`${t("tooltip_choose_connection")} (${t("apply_to_device")})`}
                onClick={() => void startStripAction("apply")}
                onSelectMode={(mode) => void startStripActionWithMode("apply", mode)}
                serialPort={serialPort}
                size="small"
                startIcon={<Upload />}
                tooltip={t("apply_to_device")}
                variant="contained"
              />
              <Button
                size="small"
                onClick={syncActiveSimulatorLayoutToDevice}
                disabled={deviceStripConfig.pixelCount > 512}
              >
                Match active simulator layout
              </Button>
            </Box>
            {deviceStripConfig.pixelCount > 512 && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Simulator layouts support up to 512 pixels; the device supports up to 1024.
              </Alert>
            )}
            {deviceStripConfigStatus === "error" && deviceStripConfigError && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {deviceStripConfigError}
              </Alert>
            )}
          </>
        )}

        {tabValue === 3 && (
          <>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              Simulator layouts
            </Typography>
            <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
              Choose which layout to use when simulating. You can add and edit layouts below.
            </Typography>
            <List dense sx={{ bgcolor: "action.hover", borderRadius: 1, mb: 2 }}>
              {simulatorLayouts.map((layout) => (
                <ListItem
                  key={layout.id}
                  secondaryAction={
                    <IconButton
                      edge="end"
                      size="small"
                      onClick={() => removeSimulatorLayout(layout.id)}
                      disabled={simulatorLayouts.length <= 1}
                    >
                      <Delete fontSize="small" />
                    </IconButton>
                  }
                >
                  <Radio
                    checked={activeSimulatorLayoutId === layout.id}
                    onChange={() => setActiveSimulatorLayout(layout.id)}
                    size="small"
                    sx={{ mr: 0.5 }}
                  />
                  <ListItemText
                    primary={
                      <Box
                        component="span"
                        display="flex"
                        alignItems="center"
                        gap={1}
                        flexWrap="wrap"
                      >
                        <TextField
                          size="small"
                          value={layout.name}
                          onChange={(e) =>
                            updateSimulatorLayout(layout.id, { name: e.target.value })
                          }
                          onClick={(e) => e.stopPropagation()}
                          sx={{
                            minWidth: 100,
                            ".MuiInputBase-input": { py: 0.25, fontSize: "0.875rem" },
                          }}
                        />
                        <FormControl size="small" sx={{ minWidth: 90 }}>
                          <Select
                            value={layout.type}
                            onChange={(e) =>
                              updateSimulatorLayout(layout.id, {
                                type: e.target.value as SimulatorLayout,
                              })
                            }
                            onClick={(e) => e.stopPropagation()}
                            sx={{ ".MuiSelect-select": { py: 0.25 } }}
                          >
                            {(Object.keys(LAYOUT_LABELS) as SimulatorLayout[]).map((type) => (
                              <MenuItem key={type} value={type}>
                                {LAYOUT_LABELS[type]}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        <TextField
                          type="number"
                          size="small"
                          value={layout.pixelCount}
                          onChange={(e) =>
                            updateSimulatorLayout(layout.id, {
                              pixelCount: parseInt(e.target.value, 10) || 64,
                            })
                          }
                          inputProps={{ min: 1, max: 512 }}
                          sx={{
                            width: 72,
                            ".MuiInputBase-input": { py: 0.25, fontSize: "0.875rem" },
                          }}
                        />
                      </Box>
                    }
                  />
                </ListItem>
              ))}
            </List>
            <Button size="small" startIcon={<Add />} onClick={handleAddLayout} variant="outlined">
              Add layout
            </Button>
          </>
        )}
      </DialogContent>
      <UploadDialog
        open={stripAction !== null}
        ip={ip}
        initialMode={stripActionMode}
        confirmLabel={t(stripAction === "read" ? "read_from_device" : "apply_to_device")}
        uploading={isConnectingStrip}
        error={stripActionError}
        onClose={() => {
          if (!isConnectingStrip) {
            setStripAction(null);
            setStripActionMode(undefined);
            setStripActionError(null);
          }
        }}
        onConfirm={handleStripConnectionChoice}
      />
    </Dialog>
  );
};

export default Settings;
