/**
 * When the app is built with `npm run build:esp` it is served by the
 * NeopixelCommander firmware itself, so the device is the page's own host.
 * Returns that host (e.g. "192.168.1.42" or "neopixel.local"), or null for
 * every other build (hosted website, dev server, Tauri).
 */
export function servedFromDeviceHost(
  deviceBuild: unknown = import.meta.env.VITE_DEVICE_BUILD,
  host: string = typeof location === "undefined" ? "" : location.host,
): string | null {
  if (String(deviceBuild) !== "true") return null;
  return host || null;
}
