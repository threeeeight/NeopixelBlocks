import { Usb, Wifi } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Select,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listNativeSerialPorts,
  type NativeSerialPort,
  requestWebSerialPort,
} from "../serialUpload";
import {
  type ConnectionChoice,
  type ConnectionMode,
  getAvailableConnectionModes,
  isNativeSerialAvailable,
  serialUnavailableReason,
} from "../utils/connectionModes";
import { isTauri } from "../utils/isTauri";

export type { ConnectionChoice as UploadChoice };

interface UploadDialogProps {
  open: boolean;
  ip: string | null;
  initialMode?: ConnectionMode;
  confirmLabel: string;
  uploading?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (choice: ConnectionChoice) => Promise<void> | void;
}

const UploadDialog = ({
  open,
  ip,
  initialMode,
  confirmLabel,
  uploading = false,
  error = null,
  onClose,
  onConfirm,
}: UploadDialogProps) => {
  const { t } = useTranslation();
  const available = getAvailableConnectionModes();
  const nativeSerial = isNativeSerialAvailable();
  const [mode, setMode] = useState<ConnectionMode>(available[0] ?? "websocket");
  const [ports, setPorts] = useState<NativeSerialPort[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [portsError, setPortsError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const modes = getAvailableConnectionModes();
    const preferred =
      initialMode && modes.includes(initialMode) ? initialMode : (modes[0] ?? "websocket");
    setMode(preferred);
    setSelectedPath("");
    setPortsError(null);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open || !nativeSerial) return;

    let cancelled = false;
    const loadPorts = async () => {
      try {
        const nextPorts = await listNativeSerialPorts();
        if (cancelled) return;
        setPorts(nextPorts);
        setSelectedPath((current) => current || nextPorts[0]?.path || "");
        setPortsError(null);
      } catch (loadError) {
        if (cancelled) return;
        setPorts([]);
        setPortsError(loadError instanceof Error ? loadError.message : String(loadError));
      }
    };

    void loadPorts();
    return () => {
      cancelled = true;
    };
  }, [open, nativeSerial]);

  const websocketAvailable = available.includes("websocket");
  const serialAvailable = available.includes("serial");
  const canUpload =
    !uploading &&
    ((mode === "websocket" && websocketAvailable) ||
      (mode === "serial" && serialAvailable && (!nativeSerial || Boolean(selectedPath))));

  const handleConfirm = async () => {
    if (mode === "websocket") {
      await onConfirm({ mode: "websocket" });
      return;
    }

    if (nativeSerial) {
      if (!selectedPath) return;
      await onConfirm({ mode: "serial", path: selectedPath });
      return;
    }

    try {
      const port = await requestWebSerialPort();
      await onConfirm({ mode: "serial", port });
    } catch (requestError) {
      const name = requestError instanceof DOMException ? requestError.name : "";
      if (name === "NotFoundError" || name === "AbortError") return;
      setPortsError(requestError instanceof Error ? requestError.message : String(requestError));
    }
  };

  const refreshPorts = async () => {
    try {
      const nextPorts = await listNativeSerialPorts();
      setPorts(nextPorts);
      setSelectedPath((current) =>
        nextPorts.some((port) => port.path === current) ? current : nextPorts[0]?.path || "",
      );
      setPortsError(null);
    } catch (loadError) {
      setPortsError(loadError instanceof Error ? loadError.message : String(loadError));
    }
  };

  return (
    <Dialog open={open} onClose={uploading ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>{t("upload_choose_connection")}</DialogTitle>
      <DialogContent>
        <List>
          <ListItemButton
            aria-label={t("upload_via_websocket")}
            selected={mode === "websocket"}
            disabled={!websocketAvailable || uploading}
            onClick={() => setMode("websocket")}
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
            selected={mode === "serial"}
            disabled={!serialAvailable || uploading}
            onClick={() => setMode("serial")}
          >
            <ListItemIcon>
              <Usb />
            </ListItemIcon>
            <ListItemText
              primary={t("upload_via_serial")}
              secondary={
                serialAvailable ? t("upload_serial_description") : t(serialUnavailableReason())
              }
            />
          </ListItemButton>
        </List>

        {mode === "serial" && nativeSerial && (
          <Box display="flex" gap={1} alignItems="center" sx={{ mt: 1 }}>
            <FormControl fullWidth size="small">
              <InputLabel id="serial-port-label">{t("serial_port")}</InputLabel>
              <Select
                labelId="serial-port-label"
                label={t("serial_port")}
                value={selectedPath}
                onChange={(event) => setSelectedPath(event.target.value)}
                disabled={uploading}
              >
                {ports.map((port) => (
                  <MenuItem key={port.path} value={port.path}>
                    {port.name === port.path ? port.path : `${port.name} (${port.path})`}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Button onClick={() => void refreshPorts()} disabled={uploading}>
              {t("refresh_serial_ports")}
            </Button>
          </Box>
        )}

        {mode === "serial" && !isTauri() && serialAvailable && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
            {t("upload_serial_browser_hint")}
          </Typography>
        )}

        {(error || portsError) && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {error || portsError}
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={uploading}>
          {t("cancel")}
        </Button>
        <Button onClick={() => void handleConfirm()} disabled={!canUpload} variant="contained">
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default UploadDialog;
