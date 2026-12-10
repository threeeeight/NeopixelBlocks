import { Box, Button, List, ListItem, ListItemText, Typography } from "@mui/material";
import type React from "react";
import { useTranslation } from "react-i18next";
import useAppStore from "../stores/app";
import { EXAMPLES } from "../stores/examples";

interface ExamplesChooserProps {
  /** Called after an example was opened, e.g. to close the surrounding dialog. */
  onLoaded?: () => void;
}

const ExamplesChooser: React.FC<ExamplesChooserProps> = ({ onLoaded }) => {
  const { t } = useTranslation();

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>
        {t("examples")}
      </Typography>
      <List>
        {EXAMPLES.map((example) => (
          <ListItem key={example.id} sx={{ display: "flex", justifyContent: "space-between" }}>
            <ListItemText primary={t(example.nameKey)} secondary={t(example.descriptionKey)} />
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                useAppStore.getState().importFile({
                  name: t(example.nameKey),
                  content: example.content,
                });
                onLoaded?.();
              }}
            >
              {t("load")}
            </Button>
          </ListItem>
        ))}
      </List>
    </Box>
  );
};

export default ExamplesChooser;
