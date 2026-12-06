import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { buildHeader } from "./export-webapp.mjs";

/** Parses the byte arrays back out of the generated header, keyed by URL path. */
function parseHeader(header: string): Map<string, { type: string; bytes: Buffer }> {
  const arrays = new Map<string, Buffer>();
  for (const m of header.matchAll(/DATA_(\d+)\[\] PROGMEM = \{\n([\s\S]*?)\n\};/g)) {
    arrays.set(
      m[1],
      Buffer.from(m[2].match(/0x[0-9a-f]{2}/g)?.map((h) => Number.parseInt(h, 16)) ?? []),
    );
  }
  const files = new Map<string, { type: string; bytes: Buffer }>();
  for (const m of header.matchAll(
    /\{"([^"]+)", "([^"]+)", NEOPIXELCOMMANDER_WEBAPP_DATA_(\d+), sizeof/g,
  )) {
    files.set(m[1], { type: m[2], bytes: arrays.get(m[3]) as Buffer });
  }
  return files;
}

describe("buildHeader", () => {
  let dir: string;

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("embeds every gzipped file byte for byte with its URL path and content type", () => {
    dir = mkdtempSync(join(tmpdir(), "export-webapp-"));
    mkdirSync(join(dir, "assets"));
    const html = gzipSync("<!doctype html>");
    const js = gzipSync("console.log(1);".repeat(50));
    writeFileSync(join(dir, "index.html.gz"), html);
    writeFileSync(join(dir, "assets/index-abc.js.gz"), js);

    const header = buildHeader(dir);
    const files = parseHeader(header);

    expect(header).toContain("#define NEOPIXELCOMMANDER_HAS_WEBAPP 1");
    expect(header).toContain("NEOPIXELCOMMANDER_WEBAPP_FILE_COUNT = 2;");
    expect(files.get("/index.html")).toEqual({ type: "text/html", bytes: html });
    expect(files.get("/assets/index-abc.js")).toEqual({
      type: "application/javascript",
      bytes: js,
    });
  });

  it("refuses a build without index.html", () => {
    dir = mkdtempSync(join(tmpdir(), "export-webapp-"));
    writeFileSync(join(dir, "app.js.gz"), gzipSync("x"));
    expect(() => buildHeader(dir)).toThrow("no index.html.gz");
  });

  it("refuses files it has no content type for", () => {
    dir = mkdtempSync(join(tmpdir(), "export-webapp-"));
    writeFileSync(join(dir, "index.html.gz"), gzipSync("x"));
    writeFileSync(join(dir, "data.bin.gz"), gzipSync("x"));
    expect(() => buildHeader(dir)).toThrow("No content type for /data.bin");
  });
});
