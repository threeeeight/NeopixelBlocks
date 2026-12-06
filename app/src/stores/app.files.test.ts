import { beforeEach, describe, expect, it, vi } from "vitest";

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
