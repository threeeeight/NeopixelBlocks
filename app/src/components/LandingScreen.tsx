import { Add, Description, MenuBook, OpenInNew, School } from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardActionArea,
  Chip,
  Link,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Typography,
} from "@mui/material";
import type * as React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import { EXAMPLES, type Example } from "../stores/examples";
import { servedFromDeviceHost } from "../utils/deviceHost";
import { getPlatform } from "../utils/getPlatform";
import { isTauri } from "../utils/isTauri";
import { FIRMWARE_UPLOADER_URL } from "./EspInstallDialog";

const DESKTOP_RELEASES_URL = "https://github.com/thomasgeissl/NeopixelBlocks/releases/latest";
const RECENT_FILES = 3;

/** Small static picture of the strip in the example's colors. */
const LedPreview = ({ colors }: { colors: string[] }) => (
  <Box
    display="flex"
    justifyContent="center"
    gap={0.75}
    sx={{ py: 2, bgcolor: "#1e1e1e" }}
    aria-hidden
  >
    {colors.map((color, i) => (
      <Box
        // biome-ignore lint/suspicious/noArrayIndexKey: fixed list, colors repeat
        key={i}
        sx={{ width: 14, height: 14, borderRadius: "50%", bgcolor: color }}
      />
    ))}
  </Box>
);

const ExampleCard = ({ example, onOpen }: { example: Example; onOpen: () => void }) => {
  const { t } = useTranslation();
  return (
    <Card variant="outlined">
      <CardActionArea
        onClick={onOpen}
        sx={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "stretch" }}
      >
        <LedPreview colors={example.colors} />
        <Box sx={{ p: 1.5, flex: 1 }}>
          <Typography variant="subtitle2">{t(example.nameKey)}</Typography>
          <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
            {t(example.descriptionKey)}
          </Typography>
          <Box display="flex" gap={0.5} flexWrap="wrap">
            {example.concepts.map((concept) => (
              <Chip key={concept} label={t(`concept_${concept}`)} size="small" variant="outlined" />
            ))}
          </Box>
        </Box>
      </CardActionArea>
    </Card>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Box component="section" sx={{ mb: 4 }}>
    <Typography variant="h6" component="h2" gutterBottom>
      {title}
    </Typography>
    {children}
  </Box>
);

/** Start screen: continue a program, open an example, or set up the hardware. */
const LandingScreen: React.FC = () => {
  const { t, i18n } = useTranslation();
  const files = useAppStore((state) => state.files);
  const servedFromDevice = servedFromDeviceHost() !== null;
  const showDesktopDownload = !isTauri() && getPlatform() === "other" && !servedFromDevice;
  const recentFiles = [...files].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, RECENT_FILES);

  const close = () => useAppStore.getState().setShowLanding(false);

  const openFile = (fileId: string) => {
    useAppStore.getState().openTab(fileId);
    close();
  };

  const openExample = (example: Example) => {
    const store = useAppStore.getState();
    store.importFile({ name: t(example.nameKey), content: example.content });
    store.setShowPreview(true);
    store.requestSimulatorRun();
    close();
  };

  const newProgram = () => {
    const store = useAppStore.getState();
    const fileId = store.createFile(t("untitled_file", { number: store.files.length + 1 }));
    store.openTab(fileId);
    close();
  };

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", bgcolor: "background.default" }}>
      <Box sx={{ maxWidth: 1200, mx: "auto", px: { xs: 2, sm: 3 }, py: { xs: 2, sm: 4 } }}>
        <Box sx={{ mb: 3 }}>
          <Typography variant="h5" component="h1">
            {t("landing_title")}
          </Typography>
          <Typography variant="body1" color="textSecondary">
            {t("landing_subtitle")}
          </Typography>
        </Box>

        <Box
          sx={{
            display: "grid",
            gap: { xs: 0, md: 4 },
            gridTemplateColumns: { xs: "1fr", md: "minmax(0, 1fr) 320px" },
            alignItems: "start",
          }}
        >
          <Box>
            <Section title={t("landing_examples_title")}>
              <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                {t("landing_examples_subtitle")}
              </Typography>
              <Box
                sx={{
                  display: "grid",
                  gap: 2,
                  gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
                }}
              >
                {EXAMPLES.map((example) => (
                  <ExampleCard
                    key={example.id}
                    example={example}
                    onOpen={() => openExample(example)}
                  />
                ))}
              </Box>
            </Section>
          </Box>

          <Box>
            <Section title={t("landing_your_programs")}>
              <Paper variant="outlined">
                <List dense disablePadding>
                  {recentFiles.map((file) => (
                    <ListItemButton key={file.id} onClick={() => openFile(file.id)}>
                      <ListItemIcon sx={{ minWidth: 36 }}>
                        <Description fontSize="small" />
                      </ListItemIcon>
                      <ListItemText
                        primary={file.name}
                        secondary={new Date(file.updatedAt).toLocaleString(i18n.language)}
                      />
                    </ListItemButton>
                  ))}
                </List>
              </Paper>
              <Box display="flex" gap={1} flexWrap="wrap" sx={{ mt: 1.5 }}>
                <Button variant="contained" onClick={close}>
                  {t("landing_continue")}
                </Button>
                <Button variant="outlined" startIcon={<Add />} onClick={newProgram}>
                  {t("landing_new_program")}
                </Button>
              </Box>
            </Section>

            <Section title={t("landing_learn_title")}>
              <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
                {t("landing_learn_text")}
              </Typography>
              <Button
                variant="outlined"
                startIcon={<School />}
                onClick={() => useAppStore.getState().toggleShowSchool()}
              >
                {t("information")}
              </Button>
            </Section>

            {/* Not needed when the board itself serves the editor. */}
            {!servedFromDevice && (
              <Section title={t("landing_hardware_title")}>
                <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
                  {t("landing_hardware_subtitle")}
                </Typography>
                <Box component="ol" sx={{ pl: 2.5, my: 1 }}>
                  {(["flash", "connect", "upload"] as const).map((step) => (
                    <li key={step}>
                      <Typography variant="body2" sx={{ mb: 1 }}>
                        <strong>{t(`landing_step_${step}_title`)}:</strong>{" "}
                        {t(`landing_step_${step}_text`)}
                      </Typography>
                    </li>
                  ))}
                </Box>
                <Box display="flex" gap={1} flexWrap="wrap">
                  <Button
                    size="small"
                    variant="outlined"
                    href={FIRMWARE_UPLOADER_URL}
                    target="_blank"
                    rel="noopener"
                    endIcon={<OpenInNew />}
                  >
                    {t("esp_open_uploader")}
                  </Button>
                  <Button
                    size="small"
                    startIcon={<MenuBook />}
                    onClick={() => useAppStore.getState().setShowEspInstall(true)}
                  >
                    {t("landing_full_guide")}
                  </Button>
                </Box>
                {showDesktopDownload && (
                  <Typography variant="body2" color="textSecondary" sx={{ mt: 2 }}>
                    {t("landing_desktop_hint")}{" "}
                    <Link href={DESKTOP_RELEASES_URL} target="_blank" rel="noopener">
                      {t("download_desktop_app")}
                    </Link>
                  </Typography>
                )}
              </Section>
            )}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

export default LandingScreen;
