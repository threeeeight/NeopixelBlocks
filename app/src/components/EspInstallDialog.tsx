import { OpenInNew } from "@mui/icons-material";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
  useMediaQuery,
} from "@mui/material";
import type * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import DialogTitleWithClose from "./utils/DialogTitleWithClose";

export const FIRMWARE_UPLOADER_URL = "https://threeeeight.github.io/NeopixelCommander/#/uploader";

const ARDUINO_LIBRARIES = [
  "NeopixelCommander",
  "ESP Async WebServer (ESP32Async)",
  "Async TCP (ESP32Async)",
  "Adafruit NeoPixel",
  "ArduinoJson (7.x)",
];

const Code = ({ children }: { children: React.ReactNode }) => (
  <Box
    component="code"
    sx={{ fontFamily: "monospace", bgcolor: "action.hover", px: 0.5, borderRadius: 0.5 }}
  >
    {children}
  </Box>
);

const EspInstallDialog: React.FC = () => {
  const { t } = useTranslation();
  const setShowEspInstall = useAppStore((state) => state.setShowEspInstall);
  const isMobile = useMediaQuery("(max-width:600px)");
  const close = () => setShowEspInstall(false);

  return (
    <Dialog open={true} onClose={close} maxWidth="md" fullWidth fullScreen={isMobile}>
      <DialogTitleWithClose onClose={close}>{t("install_on_esp32")}</DialogTitleWithClose>
      <DialogContent>
        <Typography variant="body1" gutterBottom>
          {t("esp_install_intro")}
        </Typography>

        <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
          {t("esp_supported_boards")}
        </Typography>
        <Box component="ul" sx={{ mt: 0 }}>
          <li>
            <Typography variant="body2">
              <strong>LOLIN S2 Mini (ESP32-S2)</strong>: {t("esp_board_s2_mini")}
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              <strong>ESP32-S3 Dev Module</strong>: {t("esp_board_s3")}
            </Typography>
          </li>
        </Box>
        <Typography variant="body2" color="textSecondary">
          {t("esp_boards_other")}
        </Typography>

        <Box sx={{ mt: 3, p: 2, bgcolor: "action.hover", borderRadius: 2 }}>
          <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
            <Typography variant="h6">{t("esp_option_web")}</Typography>
            <Chip label={t("esp_recommended")} color="primary" size="small" />
          </Box>
          <Box component="ol">
            <li>
              <Typography variant="body2">{t("esp_web_step_browser")}</Typography>
            </li>
            <li>
              <Typography variant="body2">{t("esp_web_step_firmware")}</Typography>
              <Box component="ul">
                <li>
                  <Typography variant="body2">
                    <strong>NeoPixel Commander</strong>: {t("esp_web_firmware_commander")}
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2">
                    <strong>NeoPixel Commander + Neopixel Blocks</strong>:{" "}
                    {t("esp_web_firmware_blocks")}
                  </Typography>
                </li>
              </Box>
            </li>
            <li>
              <Typography variant="body2">{t("esp_web_step_flash")}</Typography>
            </li>
          </Box>
          <Button
            variant="contained"
            href={FIRMWARE_UPLOADER_URL}
            target="_blank"
            rel="noopener"
            endIcon={<OpenInNew />}
          >
            {t("esp_open_uploader")}
          </Button>
        </Box>

        <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
          {t("esp_option_arduino")}
        </Typography>
        <Box component="ol" sx={{ mt: 0 }}>
          <li>
            <Typography variant="body2">{t("esp_arduino_step_board_package")}</Typography>
          </li>
          <li>
            <Typography variant="body2">{t("esp_arduino_step_libraries")}</Typography>
            <Box component="ul">
              {ARDUINO_LIBRARIES.map((lib) => (
                <li key={lib}>
                  <Typography variant="body2">{lib}</Typography>
                </li>
              ))}
            </Box>
          </li>
          <li>
            <Typography variant="body2">{t("esp_arduino_step_example")}</Typography>
          </li>
          <li>
            <Typography variant="body2">{t("esp_arduino_step_port")}</Typography>
          </li>
          <li>
            <Typography variant="body2">
              {t("esp_arduino_step_partition")} <Code>Huge APP (3MB No OTA/1MB SPIFFS)</Code>
            </Typography>
          </li>
        </Box>

        <Typography variant="h6" gutterBottom sx={{ mt: 3 }}>
          {t("esp_first_connection")}
        </Typography>
        <Typography variant="body2" gutterBottom>
          {t("esp_first_connection_intro")}
        </Typography>
        <Table size="small" sx={{ maxWidth: 480, mb: 2 }}>
          <TableBody>
            <TableRow>
              <TableCell>{t("esp_network")}</TableCell>
              <TableCell>
                <Code>neopixels-&lt;nr&gt;</Code>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>{t("esp_password")}</TableCell>
              <TableCell>
                <Code>password-&lt;nr&gt;</Code>
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell>{t("esp_address")}</TableCell>
              <TableCell>
                <Code>http://192.168.4.1/</Code> / <Code>http://neopixels-&lt;nr&gt;.local/</Code>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
        <Box component="ol" sx={{ mt: 0 }}>
          <li>
            <Typography variant="body2">
              {t("esp_after_step_strip")}{" "}
              <strong>
                {t("settings")} → {t("device")}
              </strong>
            </Typography>
          </li>
          <li>
            <Typography variant="body2">
              {t("esp_after_step_wifi")}{" "}
              <strong>
                {t("settings")} → {t("connection")}
              </strong>
            </Typography>
          </li>
        </Box>
      </DialogContent>
    </Dialog>
  );
};

export default EspInstallDialog;
