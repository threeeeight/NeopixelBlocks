import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { gzipOutput } from "./vite-plugin-gzip";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `vite build --mode esp`: gzipped bundle for serving from the ESP32 (NeopixelCommander).
  if (mode === "esp") {
    return {
      base: "./",
      plugins: [react(), gzipOutput()],
      define: { "import.meta.env.VITE_DEVICE_BUILD": "true" },
      build: { outDir: "dist-esp", emptyOutDir: true, sourcemap: false },
    };
  }
  return {
    base: "./",
    plugins: [react()],
  };
});
