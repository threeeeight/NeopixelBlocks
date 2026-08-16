import { Preview as PreviewIcon, School, Handyman as ToolsIcon } from "@mui/icons-material";
import { IconButton, Link, Tooltip, Typography } from "@mui/material";
import Box from "@mui/material/Box";
import type * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import { getPlatform } from "../utils/getPlatform";
import { isTauri } from "../utils/isTauri";

const Footer: React.FC = () => {
  const { t } = useTranslation();
  const toggleShowSchool = useAppStore((state) => state.toggleShowSchool);
  const setShowPreview = useAppStore((state) => state.setShowPreview);
  const setShowTools = useAppStore((state) => state.setShowTools);
  const runningInTauri = isTauri();
  const platform = getPlatform();

  return (
    <Box display="flex" alignItems="center" p={2}>
      <Typography variant="body2" color="textSecondary">
        {t("made_with_love")}{" "}
        <Link href="https://3e8.studio" target="_blank">
          3e8
        </Link>
      </Typography>
      <Box flex={1}></Box>
      {!runningInTauri && platform === "other" && (
        <Link
          href="https://github.com/thomasgeissl/NeopixelBlocks/releases/latest"
          target="_blank"
          sx={{ mr: 2 }}
        >
          Download desktop app
        </Link>
      )}
      <Tooltip title={t("tooltip_open_simulator_preview")}>
        <IconButton onClick={() => setShowPreview(true)}>
          <PreviewIcon />
        </IconButton>
      </Tooltip>
      <Tooltip title={t("tooltip_open_tools")}>
        <IconButton onClick={() => setShowTools(true)}>
          <ToolsIcon />
        </IconButton>
      </Tooltip>
      <IconButton onClick={() => toggleShowSchool()}>
        <School />
      </IconButton>
    </Box>
  );
};

export default Footer;
