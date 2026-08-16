import { ContentCopy, Download } from "@mui/icons-material";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useTranslation } from "react-i18next";

interface ArduinoExportDialogProps {
  open: boolean;
  code: string;
  filename: string;
  onClose: () => void;
  onDownload: () => void;
}

const ArduinoExportDialog = ({
  open,
  code,
  filename,
  onClose,
  onDownload,
}: ArduinoExportDialogProps) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog fullWidth maxWidth="md" onClose={onClose} open={open}>
      <DialogTitle>{t("export_arduino")}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 1.5 }} variant="body2">
          {t("export_arduino_help")}
        </Typography>
        <Box
          component="pre"
          sx={{
            bgcolor: "grey.100",
            border: 1,
            borderColor: "divider",
            borderRadius: 1,
            fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
            fontSize: 12,
            lineHeight: 1.5,
            maxHeight: 420,
            overflow: "auto",
            p: 1.5,
            whiteSpace: "pre",
          }}
        >
          {code}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t("cancel")}</Button>
        <Button onClick={() => void handleCopy()} startIcon={<ContentCopy />}>
          {copied ? t("copied") : t("copy")}
        </Button>
        <Button onClick={onDownload} startIcon={<Download />} variant="contained">
          {t("download_ino", { filename })}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ArduinoExportDialog;
