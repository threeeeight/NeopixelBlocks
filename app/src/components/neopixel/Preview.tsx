import { Close, PlayArrow, Stop as StopIcon } from "@mui/icons-material";
import {
  Box,
  Button,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import useAppStore from "../../stores/app";

const defaultLed = { r: 0, g: 0, b: 0 };

const getLEDColor = (led: { r: number; g: number; b: number }) => {
  const { r, g, b } = led;
  return `rgb(${r}, ${g}, ${b})`;
};

const getGlowIntensity = (led: { r: number; g: number; b: number }) => {
  const { r, g, b } = led;
  const brightness = (r + g + b) / 3;
  return brightness / 255;
};

/** `compact`: small panel (phones) - only show the LEDs, not the variable table. */
const Preview = ({ compact = false }: { compact?: boolean }) => {
  const { t } = useTranslation();
  const setShowPreview = useAppStore((state) => state.setShowPreview);
  const getActiveSimulatorLayout = useAppStore((state) => state.getActiveSimulatorLayout);
  const simulatorLayouts = useAppStore((state) => state.simulatorLayouts) ?? [];
  const activeSimulatorLayoutId = useAppStore((state) => state.activeSimulatorLayoutId);
  const setActiveSimulatorLayout = useAppStore((state) => state.setActiveSimulatorLayout);
  const isRunning = useAppStore((state) => state.isRunning);
  const requestSimulatorRun = useAppStore((state) => state.requestSimulatorRun);
  const requestSimulatorStop = useAppStore((state) => state.requestSimulatorStop);
  const simulatorLeds = useAppStore((state) => state.simulatorLeds) ?? [];
  const simulatorVariables = useAppStore((state) => state.simulatorVariables) ?? {};

  const activeLayout = getActiveSimulatorLayout();
  const simulatorLayout = activeLayout?.type ?? "matrix";
  const simulatorPixelCount = activeLayout?.pixelCount ?? 64;

  const ledArray = Array(simulatorPixelCount)
    .fill(null)
    .map((_, i) => simulatorLeds[i] || defaultLed);

  const ledSize = 40;
  const spacing = 10;

  const renderMatrix = () => {
    const cols = Math.ceil(Math.sqrt(simulatorPixelCount));
    const rows = Math.ceil(simulatorPixelCount / cols);
    const totalWidth = cols * (ledSize + spacing) + spacing;
    const totalHeight = rows * (ledSize + spacing) + spacing;

    return (
      <svg viewBox={`0 0 ${totalWidth} ${totalHeight}`}>
        <defs>
          {ledArray.map((led, i) => {
            const color = getLEDColor(led);
            const intensity = getGlowIntensity(led);
            return (
              <radialGradient key={`gradient-${i}`} id={`glow-${i}`}>
                <stop offset="0%" stopColor={color} stopOpacity={intensity} />
                <stop offset="50%" stopColor={color} stopOpacity={intensity * 0.5} />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </radialGradient>
            );
          })}
        </defs>
        {ledArray.map((led, index) => {
          const row = Math.floor(index / cols);
          const col = index % cols;
          const x = spacing + col * (ledSize + spacing);
          const y = spacing + row * (ledSize + spacing);
          const color = getLEDColor(led);
          const intensity = getGlowIntensity(led);
          const cx = x + ledSize / 2;
          const cy = y + ledSize / 2;
          return (
            <g key={index}>
              {intensity > 0.1 && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={ledSize * 0.8}
                  fill={`url(#glow-${index})`}
                  opacity={intensity}
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={ledSize / 2}
                fill={color}
                stroke="#1a1a1a"
                strokeWidth="2"
              />
              <circle
                cx={cx - 8}
                cy={cy - 8}
                r={ledSize / 6}
                fill="white"
                opacity={intensity > 0.1 ? 0.4 : 0.1}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  const renderLine = () => {
    const totalWidth = simulatorPixelCount * (ledSize + spacing) + spacing;
    const totalHeight = ledSize + 2 * spacing;

    return (
      <svg viewBox={`0 0 ${totalWidth} ${totalHeight}`}>
        <defs>
          {ledArray.map((led, i) => {
            const color = getLEDColor(led);
            const intensity = getGlowIntensity(led);
            return (
              <radialGradient key={`gradient-${i}`} id={`glow-line-${i}`}>
                <stop offset="0%" stopColor={color} stopOpacity={intensity} />
                <stop offset="50%" stopColor={color} stopOpacity={intensity * 0.5} />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </radialGradient>
            );
          })}
        </defs>
        {ledArray.map((led, index) => {
          const x = spacing + index * (ledSize + spacing) + ledSize / 2;
          const y = spacing + ledSize / 2;
          const color = getLEDColor(led);
          const intensity = getGlowIntensity(led);
          return (
            <g key={index}>
              {intensity > 0.1 && (
                <circle
                  cx={x}
                  cy={y}
                  r={ledSize * 0.8}
                  fill={`url(#glow-line-${index})`}
                  opacity={intensity}
                />
              )}
              <circle cx={x} cy={y} r={ledSize / 2} fill={color} stroke="#1a1a1a" strokeWidth="2" />
              <circle
                cx={x - 8}
                cy={y - 8}
                r={ledSize / 6}
                fill="white"
                opacity={intensity > 0.1 ? 0.4 : 0.1}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  const renderRing = () => {
    const radius = Math.max(120, simulatorPixelCount * 4);
    const centerX = radius + spacing * 2;
    const centerY = radius + spacing * 2;
    const size = radius * 2 + spacing * 4;

    return (
      <svg viewBox={`0 0 ${size} ${size}`}>
        <defs>
          {ledArray.map((led, i) => {
            const color = getLEDColor(led);
            const intensity = getGlowIntensity(led);
            return (
              <radialGradient key={`gradient-${i}`} id={`glow-ring-${i}`}>
                <stop offset="0%" stopColor={color} stopOpacity={intensity} />
                <stop offset="50%" stopColor={color} stopOpacity={intensity * 0.5} />
                <stop offset="100%" stopColor={color} stopOpacity="0" />
              </radialGradient>
            );
          })}
        </defs>
        {ledArray.map((led, index) => {
          const angle = (index / simulatorPixelCount) * 2 * Math.PI - Math.PI / 2;
          const x = centerX + radius * Math.cos(angle);
          const y = centerY + radius * Math.sin(angle);
          const color = getLEDColor(led);
          const intensity = getGlowIntensity(led);
          return (
            <g key={index}>
              {intensity > 0.1 && (
                <circle
                  cx={x}
                  cy={y}
                  r={ledSize * 0.8}
                  fill={`url(#glow-ring-${index})`}
                  opacity={intensity}
                />
              )}
              <circle cx={x} cy={y} r={ledSize / 2} fill={color} stroke="#1a1a1a" strokeWidth="2" />
              <circle
                cx={x - 8}
                cy={y - 8}
                r={ledSize / 6}
                fill="white"
                opacity={intensity > 0.1 ? 0.4 : 0.1}
              />
            </g>
          );
        })}
      </svg>
    );
  };

  const renderLayout = () => {
    switch (simulatorLayout) {
      case "line":
        return renderLine();
      case "ring":
        return renderRing();
      case "matrix":
      default:
        return renderMatrix();
    }
  };

  return (
    <Box
      component="aside"
      aria-label={t("simulator")}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        bgcolor: "background.paper",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, pt: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 500, flex: 1 }}>
          {t("simulator")}
        </Typography>
        <Tooltip title={t("close_simulator")}>
          <IconButton
            aria-label={t("close_simulator")}
            size="small"
            onClick={() => setShowPreview(false)}
          >
            <Close fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 1 }}>
        {!isRunning ? (
          <Button
            variant="contained"
            color="secondary"
            size="small"
            startIcon={<PlayArrow />}
            onClick={() => requestSimulatorRun()}
            sx={{ flexShrink: 0 }}
          >
            {t("simulate")}
          </Button>
        ) : (
          <Button
            variant="outlined"
            color="error"
            size="small"
            startIcon={<StopIcon />}
            onClick={() => requestSimulatorStop()}
            sx={{ flexShrink: 0 }}
          >
            {t("stop")}
          </Button>
        )}
        <FormControl size="small" fullWidth sx={{ minWidth: 0 }}>
          <InputLabel id="preview-choose-layout">{t("choose_layout")}</InputLabel>
          <Select
            labelId="preview-choose-layout"
            label={t("choose_layout")}
            value={activeSimulatorLayoutId ?? activeLayout?.id ?? ""}
            onChange={(e) => setActiveSimulatorLayout(e.target.value || null)}
          >
            {simulatorLayouts.map((layout) => (
              <MenuItem key={layout.id} value={layout.id}>
                {layout.name} ({layout.pixelCount})
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      <Box
        sx={{
          flex: 1,
          minHeight: 120,
          // Theme background (same as toolbar/footer): off (black) LEDs stay visible.
          bgcolor: "background.default",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          p: 1,
          "& > svg": { width: "100%", height: "100%" },
        }}
      >
        {renderLayout()}
      </Box>
      {!compact && Object.keys(simulatorVariables).length > 0 && (
        <Box sx={{ maxHeight: "35%", overflow: "auto", px: 2, py: 1 }}>
          <Typography variant="subtitle2" color="text.secondary">
            {t("variable_inspector")}
          </Typography>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t("variable_name")}</TableCell>
                <TableCell>{t("variable_value")}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {Object.entries(simulatorVariables).map(([name, value]) => (
                <TableRow key={name}>
                  <TableCell component="th" scope="row" sx={{ fontFamily: "monospace" }}>
                    {name}
                  </TableCell>
                  <TableCell sx={{ fontFamily: "monospace" }}>
                    {value === undefined
                      ? "—"
                      : typeof value === "object" && value !== null
                        ? JSON.stringify(value)
                        : String(value)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Box>
  );
};

export default Preview;
