import { isTauri } from "./utils/isTauri";

export interface NativeSerialPort {
  path: string;
  name: string;
}

type TauriInvoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

async function invoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import("@tauri-apps/api/core");
  return (tauriInvoke as TauriInvoke)<T>(command, args);
}

export function isWebSerialSupported(): boolean {
  return typeof navigator !== "undefined" && navigator.serial !== undefined;
}

export async function requestWebSerialPort(): Promise<SerialPort> {
  if (!navigator.serial) {
    throw new Error("Web Serial is not available");
  }
  return navigator.serial.requestPort();
}

export async function getGrantedWebSerialPort(): Promise<SerialPort | null> {
  if (!navigator.serial) return null;
  const ports = await navigator.serial.getPorts();
  return ports[0] ?? null;
}

export async function listNativeSerialPorts(): Promise<NativeSerialPort[]> {
  if (!isTauri()) return [];
  return invoke<NativeSerialPort[]>("serial_list_ports");
}
