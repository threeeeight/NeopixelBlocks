import { Close } from "@mui/icons-material";
import { DialogTitle, IconButton } from "@mui/material";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** Dialog title with a close button; needed for full-screen dialogs on phones (no backdrop). */
const DialogTitleWithClose = ({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <DialogTitle sx={{ pr: 6 }}>
      {children}
      <IconButton
        aria-label={t("close")}
        onClick={onClose}
        sx={{ position: "absolute", right: 8, top: 8 }}
      >
        <Close />
      </IconButton>
    </DialogTitle>
  );
};

export default DialogTitleWithClose;
