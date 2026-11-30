import { Box, Slider, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import ControlStructureDemo from "./ControlStructureDemo";
import {
  forProgram,
  type IfCondition,
  ifElseProgram,
  LED_COUNT,
  repeatProgram,
  sequenceProgram,
  whileProgram,
} from "./controlStructures";
import TabPanel from "./TabPanel";

const LabeledSlider = ({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) => (
  <Box sx={{ display: "flex", alignItems: "center", gap: 2, maxWidth: 360 }}>
    <Typography variant="body2" sx={{ minWidth: 90 }}>
      {label}: <strong>{value}</strong>
    </Typography>
    <Slider
      size="small"
      value={value}
      min={min}
      max={max}
      step={1}
      marks
      onChange={(_, v) => onChange(v as number)}
      aria-label={label}
    />
  </Box>
);

const Programming = ({ tabValue, index }: { tabValue: number; index: number }) => {
  const { t } = useTranslation();

  const [repeatTimes, setRepeatTimes] = useState(5);
  const [forFrom, setForFrom] = useState(0);
  const [forTo, setForTo] = useState(9);
  const [forBy, setForBy] = useState(1);
  const [ifCondition, setIfCondition] = useState<IfCondition>("even");
  const [whileLimit, setWhileLimit] = useState(4);

  const sequence = useMemo(() => sequenceProgram(), []);
  const repeat = useMemo(() => repeatProgram(repeatTimes), [repeatTimes]);
  const forLoop = useMemo(() => forProgram(forFrom, forTo, forBy), [forFrom, forTo, forBy]);
  const ifElse = useMemo(() => ifElseProgram(ifCondition), [ifCondition]);
  const whileLoop = useMemo(() => whileProgram(whileLimit), [whileLimit]);

  const concepts = [
    ["programmingConceptsCommands", "programmingConceptsCommandsExplanation"],
    ["programmingConceptsVariables", "programmingConceptsVariablesExplanation"],
    ["programmingConceptsFunctions", "programmingConceptsFunctionsExplanation"],
    ["programmingConceptsLoops", "programmingConceptsLoopsExplanation"],
    ["programmingConceptsConditionals", "programmingConceptsConditionalsExplanation"],
  ];

  return (
    <TabPanel value={tabValue} index={index}>
      <Box sx={{ mt: 2 }}>
        <Typography variant="body1" gutterBottom>
          {t("programmingIntro")}
        </Typography>
        <Typography variant="h6" gutterBottom>
          {t("programmingConcepts")}
        </Typography>
        <Typography variant="body1" gutterBottom>
          {t("programmingConceptsDescription")}
        </Typography>
        <Box component="ul" sx={{ pl: 3 }}>
          {concepts.map(([name, explanation]) => (
            <Typography key={name} component="li" variant="body2" gutterBottom>
              <strong>{t(name)}: </strong>
              {t(explanation)}
            </Typography>
          ))}
          <Typography component="li" variant="body2">
            {t("programmingConceptsConditionalsExample")}
          </Typography>
        </Box>

        <Typography variant="h5" sx={{ mt: 4 }} gutterBottom>
          {t("controlStructures")}
        </Typography>
        <Typography variant="body1" sx={{ mb: 3 }}>
          {t("controlStructuresIntro")}
        </Typography>

        <ControlStructureDemo
          title={t("sequenceTitle")}
          explanation={t("sequenceExplanation")}
          hint={t("sequenceHint")}
          program={sequence}
        />

        <ControlStructureDemo
          key={`repeat-${repeatTimes}`}
          title={t("repeatTitle")}
          explanation={t("repeatExplanation")}
          hint={t("repeatHint")}
          program={repeat}
          controls={
            <LabeledSlider
              label={t("demoTimes")}
              value={repeatTimes}
              min={1}
              max={LED_COUNT}
              onChange={setRepeatTimes}
            />
          }
        />

        <ControlStructureDemo
          key={`for-${forFrom}-${forTo}-${forBy}`}
          title={t("forTitle")}
          explanation={t("forExplanation")}
          hint={t("forHint")}
          program={forLoop}
          controls={
            <>
              <LabeledSlider
                label={t("demoFrom")}
                value={forFrom}
                min={0}
                max={LED_COUNT - 1}
                onChange={setForFrom}
              />
              <LabeledSlider
                label={t("demoTo")}
                value={forTo}
                min={0}
                max={LED_COUNT - 1}
                onChange={setForTo}
              />
              <LabeledSlider
                label={t("demoBy")}
                value={forBy}
                min={1}
                max={4}
                onChange={setForBy}
              />
            </>
          }
        />

        <ControlStructureDemo
          key={`if-${ifCondition}`}
          title={t("ifElseTitle")}
          explanation={t("ifElseExplanation")}
          hint={t("ifElseHint")}
          program={ifElse}
          controls={
            <ToggleButtonGroup
              size="small"
              exclusive
              value={ifCondition}
              onChange={(_, v: IfCondition | null) => v && setIfCondition(v)}
              aria-label={t("demoCondition")}
            >
              <ToggleButton sx={{ textTransform: "none" }} value="even">
                {t("conditionEven")}
              </ToggleButton>
              <ToggleButton sx={{ textTransform: "none" }} value="lessThan5">
                {t("conditionLessThan5")}
              </ToggleButton>
              <ToggleButton sx={{ textTransform: "none" }} value="equals3">
                {t("conditionEquals3")}
              </ToggleButton>
            </ToggleButtonGroup>
          }
        />

        <ControlStructureDemo
          key={`while-${whileLimit}`}
          title={t("whileTitle")}
          explanation={t("whileExplanation")}
          hint={t("whileHint")}
          program={whileLoop}
          controls={
            <LabeledSlider
              label={t("demoLimit")}
              value={whileLimit}
              min={0}
              max={LED_COUNT}
              onChange={setWhileLimit}
            />
          }
        />
      </Box>
    </TabPanel>
  );
};

export default Programming;
