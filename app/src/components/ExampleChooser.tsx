import { Box, Button, List, ListItem, ListItemText, Typography } from "@mui/material";
import type React from "react";
import { useTranslation } from "react-i18next";
import type { File } from "../stores/app";
import useAppStore from "../stores/app";

interface ExamplesChooserProps {
  /** Called after an example was opened, e.g. to close the surrounding dialog. */
  onLoaded?: () => void;
}

const ExamplesChooser: React.FC<ExamplesChooserProps> = ({ onLoaded }) => {
  const { t, i18n } = useTranslation();
  const examples = useAppStore((state) => state.examples);

  if (!examples || examples.length === 0) {
    return <Typography variant="body2">No examples available.</Typography>;
  }

  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 1 }}>
        {t("examples")}
      </Typography>
      <List>
        {examples.map((example: File) => (
          <ListItem key={example.id} sx={{ display: "flex", justifyContent: "space-between" }}>
            <ListItemText
              primary={example.name}
              secondary={t("example_created", {
                date: new Date(example.createdAt).toLocaleDateString(i18n.language),
              })}
            />
            <Button
              variant="outlined"
              size="small"
              onClick={() => {
                useAppStore.getState().importFile({
                  name: example.name,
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
