import { Alert, Box, Button, TextField, Typography } from "@mui/material";
import * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import { deviceUrlForHostname } from "../utils/wifiCredentials";

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; ssid: string; url: string | null }
  | { kind: "error"; message: string };

/** Lets the controller join a Wi-Fi network (sends setCredentials). */
const DeviceWifiSettings = () => {
  const { t } = useTranslation();
  const applyDeviceWifi = useAppStore((state) => state.applyDeviceWifi);
  const [ssid, setSsid] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [status, setStatus] = React.useState<Status>({ kind: "idle" });

  const save = async () => {
    setStatus({ kind: "saving" });
    const result = await applyDeviceWifi(ssid.trim(), password);
    if (result.ok) {
      setStatus({
        kind: "saved",
        ssid: ssid.trim(),
        url: result.hostname ? deviceUrlForHostname(result.hostname) : null,
      });
      setPassword("");
    } else {
      // Validation errors are i18n keys; transport errors are plain text.
      setStatus({ kind: "error", message: t(result.error) });
    }
  };

  return (
    <Box
      component="form"
      sx={{ mt: 3 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
        {t("device_wifi")}
      </Typography>
      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
        {t("device_wifi_hint")}
      </Typography>
      <Box display="flex" gap={1} flexWrap="wrap" sx={{ mb: 1 }}>
        <TextField
          label={t("wifi_ssid")}
          size="small"
          value={ssid}
          onChange={(e) => setSsid(e.target.value)}
          autoComplete="off"
          inputProps={{ maxLength: 32 }}
        />
        <TextField
          label={t("wifi_password")}
          type="password"
          size="small"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
          helperText={t("wifi_password_hint")}
          inputProps={{ maxLength: 63 }}
        />
      </Box>
      <Button
        type="submit"
        size="small"
        variant="contained"
        disabled={status.kind === "saving" || ssid.trim().length === 0}
      >
        {status.kind === "saving" ? t("saving_wifi") : t("save_wifi_to_device")}
      </Button>
      {status.kind === "saved" && (
        <Alert severity="success" sx={{ mt: 2 }}>
          {status.url
            ? t("wifi_saved", { ssid: status.ssid, url: status.url })
            : t("wifi_saved_no_url", { ssid: status.ssid })}
        </Alert>
      )}
      {status.kind === "error" && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {status.message}
        </Alert>
      )}
    </Box>
  );
};

export default DeviceWifiSettings;
