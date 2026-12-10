import { Apps, Preview as PreviewIcon, School } from "@mui/icons-material";
import { IconButton, Link, Tooltip, Typography, useMediaQuery } from "@mui/material";
import Box from "@mui/material/Box";
import type * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import { servedFromDeviceHost } from "../utils/deviceHost";
import { getPlatform } from "../utils/getPlatform";
import { isTauri } from "../utils/isTauri";

const Footer: React.FC = () => {
  const { t } = useTranslation();
  const toggleShowSchool = useAppStore((state) => state.toggleShowSchool);
  const setShowPreview = useAppStore((state) => state.setShowPreview);
  const showPreview = useAppStore((state) => state.showPreview);
  const setShowEspInstall = useAppStore((state) => state.setShowEspInstall);
  const setShowLanding = useAppStore((state) => state.setShowLanding);
  const showLanding = useAppStore((state) => state.showLanding);
  const isMobile = useMediaQuery("(max-width:600px)");
  const runningInTauri = isTauri();
  const platform = getPlatform();
  const servedFromDevice = servedFromDeviceHost() !== null;

  return (
    <Box display="flex" alignItems="center" px={2} py={isMobile ? 0.5 : 2}>
      <Typography variant="body2" color="textSecondary">
        {t("made_with_love")}{" "}
        <Link href="https://3e8.studio" target="_blank">
          3e8
        </Link>
      </Typography>
      <Box flex={1}></Box>
      {!isMobile && !servedFromDevice && (
        <Link
          component="button"
          onClick={() => setShowEspInstall(true)}
          sx={{ mr: 2, font: "inherit" }}
        >
          {t("install_on_esp32")}
        </Link>
      )}
      {!runningInTauri && platform === "other" && !isMobile && (
        <Link
          href="https://github.com/thomasgeissl/NeopixelBlocks/releases/latest"
          target="_blank"
          sx={{ mr: 2 }}
        >
          {t("download_desktop_app")}
        </Link>
      )}
      <Tooltip title={t("tooltip_examples")}>
        <IconButton aria-label={t("tooltip_examples")} onClick={() => setShowLanding(true)}>
          <Apps />
        </IconButton>
      </Tooltip>
      {/* The simulator lives in the editor, which is not mounted on the landing screen. */}
      {!showLanding && (
        <Tooltip title={t("tooltip_open_simulator_preview")}>
          <IconButton
            aria-label={t("tooltip_open_simulator_preview")}
            color={showPreview ? "primary" : "default"}
            onClick={() => setShowPreview(!showPreview)}
          >
            <PreviewIcon />
          </IconButton>
        </Tooltip>
      )}
      <IconButton onClick={() => toggleShowSchool()}>
        <School />
      </IconButton>
    </Box>
  );
};

export default Footer;
