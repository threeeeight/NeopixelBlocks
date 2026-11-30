import { Box, Dialog, DialogContent, DialogTitle, Tab, Tabs } from "@mui/material";
import * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import Electronics from "./school/Electronics";
import LedAddressing from "./school/LedAddressing";
import Programming from "./school/Programming";
import RgbColors from "./school/RgbColors";
import SystemArchitecture from "./school/SystemArchitecture";

const School: React.FC = () => {
  const { t } = useTranslation();

  const [tabValue, setTabValue] = React.useState(0);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  return (
    <Dialog
      open={true}
      onClose={() => useAppStore.getState().toggleShowSchool()}
      maxWidth="md"
      fullWidth
      sx={{ minHeight: "80vh" }}
    >
      <DialogTitle>{t("information")}</DialogTitle>
      <DialogContent sx={{ paddingTop: 2 }}>
        <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="rgb and neopixel tabs">
            <Tab label={t("rgbColors")} id="tab-0" aria-controls="tabpanel-0" />
            <Tab label={t("neopixelAddressing")} id="tab-1" aria-controls="tabpanel-1" />
            <Tab label={t("programming")} id="tab-2" aria-controls="tabpanel-2" />
            <Tab label={t("electronics")} id="tab-3" aria-controls="tabpanel-3" />
            <Tab label={t("systemArchitecture")} id="tab-4" aria-controls="tabpanel-4" />
          </Tabs>
        </Box>

        <RgbColors tabValue={tabValue} index={0} />
        <LedAddressing tabValue={tabValue} index={1} />
        <Programming tabValue={tabValue} index={2} />
        <Electronics tabValue={tabValue} index={3} />
        <SystemArchitecture tabValue={tabValue} index={4} />
      </DialogContent>
    </Dialog>
  );
};

export default School;
