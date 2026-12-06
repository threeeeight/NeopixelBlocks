import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { gzipDirectory } from "./vite-plugin-gzip";

function listFiles(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
    .sort();
}

describe("gzipDirectory", () => {
  let dir: string;

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("replaces every file, including nested ones, with a gzip that round-trips", () => {
    dir = mkdtempSync(join(tmpdir(), "gzip-test-"));
    mkdirSync(join(dir, "assets"));
    const files: Record<string, Buffer> = {
      "index.html": Buffer.from("<!doctype html><title>x</title>"),
      "assets/index-abc.js": Buffer.from("console.log('hi');".repeat(100)),
      "icon.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3, 255]),
    };
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(dir, name), content);
    }

    const written = gzipDirectory(dir);

    expect(written).toHaveLength(3);
    expect(listFiles(dir)).toEqual(["assets/index-abc.js.gz", "icon.png.gz", "index.html.gz"]);
    for (const [name, content] of Object.entries(files)) {
      expect(gunzipSync(readFileSync(join(dir, `${name}.gz`)))).toEqual(content);
    }
  });

  it("leaves files that are already gzipped untouched", () => {
    dir = mkdtempSync(join(tmpdir(), "gzip-test-"));
    const existing = gzipSync(Buffer.from("already compressed"));
    writeFileSync(join(dir, "data.json.gz"), existing);

    expect(gzipDirectory(dir)).toEqual([]);
    expect(listFiles(dir)).toEqual(["data.json.gz"]);
    expect(readFileSync(join(dir, "data.json.gz"))).toEqual(existing);
  });
});
