import { isTauri } from "./utils/isTauri";

export async function installSerialDebug() {
  if (!isTauri()) return;

  const { invoke } = await import("@tauri-apps/api/core");
  let connecting: Promise<unknown> = Promise.resolve();

  const logInvoke = async <T>(label: string, work: Promise<T>): Promise<T> => {
    try {
      const result = await work;
      console.log(`serialDebug.${label}`, result);
      return result;
    } catch (error) {
      console.error(`serialDebug.${label} failed`, error);
      throw error;
    }
  };

  const connect = (path: string) => {
    connecting = logInvoke("connect", invoke("serial_connect", { path }));
    return connecting;
  };

  const afterConnect = async <T>(label: string, work: () => Promise<T>): Promise<T> => {
    await connecting;
    return logInvoke(label, work());
  };

  const serialDebug = {
    list: () => logInvoke("list", invoke("serial_list_ports")),
    connect,
    disconnect: () => logInvoke("disconnect", invoke("serial_disconnect")),
    ping: () => afterConnect("ping", () => invoke("serial_ping")),
    request: (payload: Record<string, unknown>) =>
      afterConnect("request", () => invoke("serial_request", { payload })),
    send: (payload: Record<string, unknown>) =>
      afterConnect("send", () => invoke("serial_send", { payload })),
    test: async (path = "/dev/cu.usbmodem1101") => {
      console.log("serialDebug.test: 1/4 list");
      await serialDebug.list();
      console.log("serialDebug.test: 2/4 disconnect any old session");
      await serialDebug.disconnect();
      console.log("serialDebug.test: 3/4 connect", path);
      await connect(path);
      console.log("serialDebug.test: 4/4 ping (retries while the ESP32 boots, ~25s)");
      return serialDebug.ping();
    },
  };

  Object.assign(window, { serialDebug });
  console.info("serialDebug ready. Run this one line and wait:\n  serialDebug.test()");
}
