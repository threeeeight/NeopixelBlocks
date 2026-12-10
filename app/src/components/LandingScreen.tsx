import { Add, Description, Edit, MenuBook, OpenInNew, School } from "@mui/icons-material";
import { Box, Button, Card, CardActionArea, Chip, Link, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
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

/** Big clickable card for continuing a program or starting a new one. */
const ProgramCard = ({
  icon,
  title,
  subtitle,
  onClick,
  highlighted = false,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
  highlighted?: boolean;
}) => (
  <Card
    variant="outlined"
    sx={
      highlighted
        ? {
            borderColor: "primary.main",
            borderWidth: 2,
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.06),
          }
        : undefined
    }
  >
    <CardActionArea
      onClick={onClick}
      sx={{
        height: "100%",
        p: 2,
        display: "flex",
        alignItems: "center",
        gap: 2,
        justifyContent: "flex-start",
      }}
    >
      <Box
        sx={{
          width: 48,
          height: 48,
          flexShrink: 0,
          borderRadius: 2,
          display: "grid",
          placeItems: "center",
          color: highlighted ? "primary.contrastText" : "primary.main",
          bgcolor: (theme) =>
            highlighted ? theme.palette.primary.main : alpha(theme.palette.primary.main, 0.1),
        }}
      >
        {icon}
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }} noWrap>
          {title}
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {subtitle}
        </Typography>
      </Box>
    </CardActionArea>
  </Card>
);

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
  const [lastFile, ...olderFiles] = [...files]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, RECENT_FILES);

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

        <Section title={t("landing_your_programs")}>
          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
            }}
          >
            {lastFile && (
              <ProgramCard
                highlighted
                icon={<Edit />}
                title={t("landing_continue")}
                subtitle={lastFile.name}
                onClick={() => openFile(lastFile.id)}
              />
            )}
            <ProgramCard
              highlighted={!lastFile}
              icon={<Add />}
              title={t("landing_new_program")}
              subtitle={t("landing_new_program_text")}
              onClick={newProgram}
            />
            {olderFiles.map((file) => (
              <ProgramCard
                key={file.id}
                icon={<Description />}
                title={file.name}
                subtitle={new Date(file.updatedAt).toLocaleString(i18n.language)}
                onClick={() => openFile(file.id)}
              />
            ))}
          </Box>
        </Section>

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
