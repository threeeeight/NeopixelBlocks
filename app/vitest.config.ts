import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}", "vite-plugin-gzip.test.ts", "scripts/**/*.test.ts"],
  },
});
