import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Node's built-in localStorage is disabled without --localstorage-file and hides
// jsdom's; the persisted store needs a working one.
vi.hoisted(() => {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, String(value)),
      removeItem: (key: string) => data.delete(key),
      clear: () => data.clear(),
    },
  });
});

import useAppStore from "./app";

describe("file delete and restore", () => {
  beforeEach(() => {
    useAppStore.setState({ files: [], tabs: [], activeTabId: null });
  });

  it("restores a deleted file with its content", () => {
    const store = useAppStore.getState();
    const id = store.createFile("Rainbow", { blocks: { languageVersion: 0, blocks: [] } });
    store.openTab(id);
    const file = useAppStore.getState().getFile(id);
    if (!file) throw new Error("file was not created");

    useAppStore.getState().deleteFile(id);
    expect(useAppStore.getState().getFile(id)).toBeUndefined();
    expect(useAppStore.getState().tabs.some((tab) => tab.fileId === id)).toBe(false);

    useAppStore.getState().restoreFile(file);
    expect(useAppStore.getState().getFile(id)).toEqual(file);
  });

  it("does not duplicate a file that still exists", () => {
    const id = useAppStore.getState().createFile("Chase");
    const file = useAppStore.getState().getFile(id);
    if (!file) throw new Error("file was not created");

    useAppStore.getState().restoreFile(file);

    expect(useAppStore.getState().files.filter((f) => f.id === id)).toHaveLength(1);
  });
});

describe("init when served by the controller", () => {
  beforeEach(() => {
    // init() pings every 30 s and reconnects; neither matters here.
    vi.spyOn(globalThis, "setInterval").mockReturnValue(
      1 as unknown as ReturnType<typeof setInterval>,
    );
    vi.spyOn(globalThis, "clearInterval").mockImplementation(() => undefined);
    useAppStore.setState({ ip: "10.0.0.9", connectionType: "serial", reconnect: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("uses the page host as the device address over Wi-Fi", () => {
    vi.stubEnv("VITE_DEVICE_BUILD", "true");
    useAppStore.getState().init();
    expect(useAppStore.getState().ip).toBe(location.host);
    expect(useAppStore.getState().connectionType).toBe("websocket");
  });

  it("keeps the configured address in the normal build", () => {
    useAppStore.getState().init();
    expect(useAppStore.getState().ip).toBe("10.0.0.9");
    expect(useAppStore.getState().connectionType).toBe("serial");
  });
});

describe("applyDeviceWifi", () => {
  it("rejects invalid credentials without contacting the device", async () => {
    const ensureDeviceConnection = vi.fn();
    useAppStore.setState({ ensureDeviceConnection });
    await expect(useAppStore.getState().applyDeviceWifi("Home", "short")).resolves.toEqual({
      ok: false,
      error: "wifi_invalid_password",
    });
    await expect(useAppStore.getState().applyDeviceWifi("", "secret123")).resolves.toEqual({
      ok: false,
      error: "wifi_invalid_ssid",
    });
    expect(ensureDeviceConnection).not.toHaveBeenCalled();
  });

  it("asks for a connection when no device is connected", async () => {
    useAppStore.setState({ ensureDeviceConnection: vi.fn().mockResolvedValue(false) });
    await expect(useAppStore.getState().applyDeviceWifi("Home", "secret123")).resolves.toEqual({
      ok: false,
      error: "Choose a device connection first",
    });
  });
});
