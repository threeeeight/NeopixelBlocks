import * as React from "react";
import useAppStore from "../stores/app";
import type { SimulatorLayout } from "../stores/app";
import TextField from "@mui/material/TextField";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  Box,
  Typography,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Radio,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Alert,
  Tab,
  Tabs,
} from "@mui/material";
import { Add, Delete } from "@mui/icons-material";
import { useTranslation } from "react-i18next";

const LAYOUT_LABELS: Record<SimulatorLayout, string> = {
  line: "Line",
  matrix: "Matrix",
  ring: "Ring",
};

const Settings: React.FC = () => {
  const ip = useAppStore((state) => state.ip);
  const setIp = useAppStore((state) => state.setIp);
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
  const { t } = useTranslation();
  const [stripConfig, setStripConfig] = React.useState(deviceStripConfig);
  const [tabValue, setTabValue] = React.useState(0);

  React.useEffect(() => {
    setStripConfig(deviceStripConfig);
  }, [deviceStripConfig]);

  const handleAddLayout = () => {
    addSimulatorLayout({
      name: "New layout",
      type: "matrix",
      pixelCount: 64,
    });
  };

  const isSavingStripConfig = deviceStripConfigStatus === "saving";
  const isLoadingStripConfig = deviceStripConfigStatus === "loading";

  return (
    <Dialog
      open={true}
      onClose={() => useAppStore.getState().setShowSettings(false)}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>{t("settings")}</DialogTitle>
      <DialogContent sx={{ paddingTop: 2, minWidth: 360 }}>
        <Box sx={{ borderBottom: 1, borderColor: "divider", mb: 3 }}>
          <Tabs
            value={tabValue}
            onChange={(_, newValue: number) => setTabValue(newValue)}
            aria-label="settings sections"
          >
            <Tab label="Connection" id="settings-tab-0" aria-controls="settings-panel-0" />
            <Tab label="Device" id="settings-tab-1" aria-controls="settings-panel-1" />
            <Tab label="Simulator" id="settings-tab-2" aria-controls="settings-panel-2" />
          </Tabs>
        </Box>

        {tabValue === 0 && (
          <TextField
            label={t("ip_address")}
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            fullWidth
          />
        )}

        {tabValue === 1 && (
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
              <Button
                size="small"
                variant="outlined"
                onClick={() => void fetchDeviceStripConfig()}
                disabled={isLoadingStripConfig || isSavingStripConfig}
              >
                {isLoadingStripConfig ? "Reading…" : "Read from device"}
              </Button>
              <Button
                size="small"
                variant="contained"
                onClick={() => void applyDeviceStripConfig(stripConfig)}
                disabled={isLoadingStripConfig || isSavingStripConfig}
              >
                {isSavingStripConfig ? "Applying…" : "Apply to device"}
              </Button>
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

        {tabValue === 2 && (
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
                  <Box component="span" display="flex" alignItems="center" gap={1} flexWrap="wrap">
                    <TextField
                      size="small"
                      value={layout.name}
                      onChange={(e) => updateSimulatorLayout(layout.id, { name: e.target.value })}
                      onClick={(e) => e.stopPropagation()}
                      sx={{ minWidth: 100, ".MuiInputBase-input": { py: 0.25, fontSize: "0.875rem" } }}
                    />
                    <FormControl size="small" sx={{ minWidth: 90 }}>
                      <Select
                        value={layout.type}
                        onChange={(e) => updateSimulatorLayout(layout.id, { type: e.target.value as SimulatorLayout })}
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
                      sx={{ width: 72, ".MuiInputBase-input": { py: 0.25, fontSize: "0.875rem" } }}
                    />
                  </Box>
                }
              />
            </ListItem>
          ))}
            </List>
            <Button
              size="small"
              startIcon={<Add />}
              onClick={handleAddLayout}
              variant="outlined"
            >
              Add layout
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default Settings;
