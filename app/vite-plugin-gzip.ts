import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { constants, gzipSync } from "node:zlib";
import type { Plugin } from "vite";

/**
 * Replaces every file in `dir` (recursively) with a level-9 gzipped `<file>.gz`.
 * Used for the ESP build: the device serves the `.gz` files with
 * `Content-Encoding: gzip`, so the uncompressed originals are not kept.
 * Returns the paths of the written `.gz` files.
 */
export function gzipDirectory(dir: string): string[] {
  const written: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      written.push(...gzipDirectory(path));
      continue;
    }
    if (path.endsWith(".gz")) continue;
    const gzPath = `${path}.gz`;
    writeFileSync(gzPath, gzipSync(readFileSync(path), { level: constants.Z_BEST_COMPRESSION }));
    unlinkSync(path);
    written.push(gzPath);
  }
  return written;
}

/** Vite plugin: gzips the whole build output after it has been written. */
export function gzipOutput(): Plugin {
  let outDir = "dist";
  return {
    name: "gzip-output",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      gzipDirectory(outDir);
    },
  };
}
