import { Pause, PlayArrow, RestartAlt, SkipNext } from "@mui/icons-material";
import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import BlocklyPreview from "./BlocklyPreview";
import type { Program, Rgb } from "./controlStructures";

const STEP_MS = 600;

const sameColor = (a: Rgb, b: Rgb) => a.r === b.r && a.g === b.g && a.b === b.b;

/** `shown` is what the strip displays; `buffered` is set but waits for a `show` block. */
const ledStyle = (shown: Rgb, buffered: Rgb) => {
  const { r, g, b } = shown;
  const lit = r + g + b > 0;
  const pending = !sameColor(shown, buffered);
  return {
    bgcolor: lit ? `rgb(${r}, ${g}, ${b})` : "grey.800",
    boxShadow: lit ? `0 0 10px rgb(${r}, ${g}, ${b})` : "none",
    border: pending
      ? `3px dashed rgb(${buffered.r}, ${buffered.g}, ${buffered.b})`
      : "2px solid black",
  };
};

interface ControlStructureDemoProps {
  title: string;
  explanation: string;
  hint: string;
  program: Program;
  /** Parameter controls (sliders, selects) shown above the program. */
  controls?: ReactNode;
}

/**
 * Step-through player for one control structure. Remount it (via `key`) whenever
 * the program parameters change so playback restarts from the beginning.
 */
const ControlStructureDemo = ({
  title,
  explanation,
  hint,
  program,
  controls,
}: ControlStructureDemoProps) => {
  const { t } = useTranslation();
  const { frames } = program;
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const atEnd = step >= frames.length - 1;
  const frame = frames[Math.min(step, frames.length - 1)];

  useEffect(() => {
    if (!playing) return;
    if (step >= frames.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step, frames.length]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (atEnd) setStep(0);
    setPlaying(true);
  };

  const reset = () => {
    setPlaying(false);
    setStep(0);
  };

  const varEntries = Object.entries(frame.vars);

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" gutterBottom>
        {explanation}
      </Typography>

      {controls && <Box sx={{ my: 2 }}>{controls}</Box>}

      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ my: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <BlocklyPreview workspace={program.workspace} highlightedBlockId={frame.blockId} />
        </Box>

        <Box sx={{ minWidth: 140 }}>
          <Typography variant="subtitle2">{t("demoVariables")}</Typography>
          {varEntries.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              –
            </Typography>
          ) : (
            varEntries.map(([name, value]) => (
              <Typography key={name} variant="body2" sx={{ fontFamily: "monospace" }}>
                {name === "round" ? t("demoRound") : name} = {value}
              </Typography>
            ))
          )}
          {frame.condition !== undefined && (
            <Chip
              size="small"
              sx={{ mt: 1 }}
              color={frame.condition ? "success" : "error"}
              label={`${t("demoCondition")}: ${frame.condition ? t("demoTrue") : t("demoFalse")}`}
            />
          )}
        </Box>
      </Stack>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", my: 2 }}>
        {frame.leds.map((led, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: LED position is its identity
          <Box key={i} sx={{ textAlign: "center" }}>
            <Box
              sx={{
                width: 28,
                height: 28,
                borderRadius: "50%",
                boxSizing: "border-box",
                transition: "background-color 0.2s",
                ...ledStyle(led, frame.buffer[i]),
              }}
            />
            <Typography variant="caption">{i}</Typography>
          </Box>
        ))}
      </Box>
      {frame.leds.some((led, i) => !sameColor(led, frame.buffer[i])) && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          {t("demoPendingShow")}
        </Typography>
      )}

      <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
        <Button
          size="small"
          variant="outlined"
          startIcon={<SkipNext />}
          disabled={atEnd || playing}
          onClick={() => setStep((s) => s + 1)}
        >
          {t("demoStep")}
        </Button>
        <Button
          size="small"
          variant="contained"
          startIcon={playing ? <Pause /> : <PlayArrow />}
          onClick={togglePlay}
        >
          {playing ? t("demoPause") : t("demoPlay")}
        </Button>
        <Button size="small" startIcon={<RestartAlt />} onClick={reset} disabled={step === 0}>
          {t("demoReset")}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {step} / {frames.length - 1}
        </Typography>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontStyle: "italic" }}>
        {hint}
      </Typography>
    </Paper>
  );
};

export default ControlStructureDemo;
