import { Settings } from "@mui/icons-material";
import { AppBar, Box, IconButton, Toolbar, Tooltip, Typography } from "@mui/material";
import type * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";

/** App bar of the landing screen; the editor has its own toolbar with the same settings button. */
const Header: React.FC = () => {
  const { t } = useTranslation();
  const setShowSettings = useAppStore((state) => state.setShowSettings);

  return (
    <AppBar
      position="static"
      color="inherit"
      elevation={0}
      sx={{ borderBottom: 1, borderColor: "divider" }}
    >
      <Toolbar variant="dense">
        <Typography variant="h6" component="div" sx={{ fontWeight: 600 }}>
          Neopixel Blocks
        </Typography>
        <Box flex={1} />
        <Tooltip title={t("tooltip_settings")}>
          <IconButton
            edge="end"
            aria-label={t("tooltip_settings")}
            onClick={() => setShowSettings(true)}
          >
            <Settings />
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
};

export default Header;
