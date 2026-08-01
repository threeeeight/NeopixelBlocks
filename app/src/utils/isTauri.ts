export function isTauri(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as any;

  // Tauri v2 exposes __TAURI_INTERNALS__ rather than the legacy globals.
  if (w.__TAURI__ || w.__TAURI_IPC__ || w.__TAURI_INTERNALS__) return true;

  const ua = window.navigator.userAgent.toLowerCase();
  return ua.includes("tauri");
}

