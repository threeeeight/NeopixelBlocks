import { ArrowDropDown, Code, Usb, Wifi } from "@mui/icons-material";
import {
  Button,
  ButtonGroup,
  Divider,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Tooltip,
} from "@mui/material";
import { type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type ConnectionMode,
  getAvailableConnectionModes,
  serialUnavailableReason,
} from "../utils/connectionModes";

interface DeviceActionButtonProps {
  label: string;
  tooltip: string;
  menuAriaLabel: string;
  startIcon: ReactNode;
  disabled?: boolean;
  size?: "small" | "medium";
  variant?: "outlined" | "contained";
  connectionType: "websocket" | "serial";
  ip: string | null;
  serialPort: string | null;
  onClick: () => void;
  onSelectMode: (mode: ConnectionMode) => void;
  onExportArduino?: () => void;
  /** Icon-only main button (narrow screens); the label stays available as aria-label. */
  compact?: boolean;
}

const DeviceActionButton = ({
  label,
  tooltip,
  menuAriaLabel,
  startIcon,
  disabled = false,
  size = "medium",
  variant = "outlined",
  connectionType,
  ip,
  serialPort,
  onClick,
  onSelectMode,
  onExportArduino,
  compact = false,
}: DeviceActionButtonProps) => {
  const { t } = useTranslation();
  const menuId = useId();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const available = getAvailableConnectionModes();
  const websocketAvailable = available.includes("websocket");
  const serialAvailable = available.includes("serial");

  const closeMenu = () => setAnchorEl(null);

  const handleSelect = (mode: ConnectionMode) => {
    closeMenu();
    onSelectMode(mode);
  };

  return (
    <>
      <Tooltip title={tooltip}>
        <ButtonGroup color="primary" disabled={disabled} size={size} variant={variant}>
          {compact ? (
            <Button aria-label={tooltip} onClick={onClick} sx={{ minWidth: 0, px: 1 }}>
              {startIcon}
            </Button>
          ) : (
            <Button aria-label={tooltip} onClick={onClick} startIcon={startIcon}>
              {label}
            </Button>
          )}
          <Button
            aria-controls={anchorEl ? menuId : undefined}
            aria-expanded={anchorEl ? "true" : undefined}
            aria-haspopup="menu"
            aria-label={menuAriaLabel}
            onClick={(event) => setAnchorEl(event.currentTarget)}
            size="small"
            title={t("tooltip_choose_connection")}
          >
            <ArrowDropDown />
          </Button>
        </ButtonGroup>
      </Tooltip>
      <Menu anchorEl={anchorEl} id={menuId} onClose={closeMenu} open={Boolean(anchorEl)}>
        <MenuItem
          disabled={!websocketAvailable}
          onClick={() => handleSelect("websocket")}
          selected={connectionType === "websocket"}
        >
          <ListItemIcon>
            <Wifi />
          </ListItemIcon>
          <ListItemText
            primary={t("upload_via_websocket")}
            secondary={
              websocketAvailable ? ip || t("no_ip_address_configured") : t("websocket_unavailable")
            }
          />
        </MenuItem>
        <MenuItem
          disabled={!serialAvailable}
          onClick={() => handleSelect("serial")}
          selected={connectionType === "serial"}
        >
          <ListItemIcon>
            <Usb />
          </ListItemIcon>
          <ListItemText
            primary={t("upload_via_serial")}
            secondary={
              serialAvailable
                ? serialPort || t("no_serial_port_configured")
                : t(serialUnavailableReason())
            }
          />
        </MenuItem>
        {onExportArduino
          ? [
              <Divider key="arduino-divider" />,
              <MenuItem
                key="arduino-export"
                onClick={() => {
                  closeMenu();
                  onExportArduino();
                }}
              >
                <ListItemIcon>
                  <Code />
                </ListItemIcon>
                <ListItemText
                  primary={t("export_arduino")}
                  secondary={t("tooltip_export_arduino")}
                />
              </MenuItem>,
            ]
          : null}
      </Menu>
    </>
  );
};

export default DeviceActionButton;
