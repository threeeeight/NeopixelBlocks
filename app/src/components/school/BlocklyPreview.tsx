import { Box } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import Blockly from "../blockly/Blockly";
import "blockly/blocks";
import type { WorkspaceState } from "./controlStructures";

const SCALE = 0.8;
const PADDING = 12;

interface BlocklyPreviewProps {
  workspace: WorkspaceState;
  /** Block to highlight (the one currently "executing"), or null for none. */
  highlightedBlockId: string | null;
}

/**
 * Read-only Blockly workspace that shows a small program with the same blocks as the
 * editor and highlights the block that is currently running.
 */
const BlocklyPreview = ({ workspace, highlightedBlockId }: BlocklyPreviewProps) => {
  const divRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const [size, setSize] = useState({ width: 0, height: 120 });

  useEffect(() => {
    if (!divRef.current) return;
    const ws = Blockly.inject(divRef.current, {
      readOnly: true,
      scrollbars: false,
      trashcan: false,
      zoom: { controls: false, wheel: false, pinch: false, startScale: SCALE },
      move: { drag: false, wheel: false, scrollbars: false },
      sounds: false,
    });
    wsRef.current = ws;
    return () => {
      ws.dispose();
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const ws = wsRef.current;
    if (!ws) return;
    Blockly.serialization.workspaces.load(workspace, ws);
    const box = ws.getBlocksBoundingBox();
    setSize({
      width: Math.ceil(box.right * SCALE + PADDING),
      height: Math.ceil(box.bottom * SCALE + PADDING),
    });
  }, [workspace]);

  // Resize the SVG after the container got its new size.
  useEffect(() => {
    if (wsRef.current && size.height > 0) Blockly.svgResize(wsRef.current);
  }, [size]);

  // Runs after the load effect above, so a freshly loaded program gets highlighted too.
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || ws.getBlockById(highlightedBlockId ?? "") === null) {
      ws?.highlightBlock(null);
      return;
    }
    ws.highlightBlock(highlightedBlockId);
  }, [highlightedBlockId]);

  return (
    <Box sx={{ overflowX: "auto", maxWidth: "100%" }}>
      <Box
        ref={divRef}
        data-testid="blockly-preview"
        sx={{
          width: size.width ? `max(100%, ${size.width}px)` : "100%",
          height: size.height,
          "& .blocklyMainBackground": { stroke: "none" },
          // Blockly only embosses highlighted blocks; make the running block clearly visible.
          "& .blocklyHighlighted > .blocklyPath": {
            stroke: "#ffd600",
            strokeWidth: "4px",
            filter: "none",
          },
        }}
      />
    </Box>
  );
};

export default BlocklyPreview;
