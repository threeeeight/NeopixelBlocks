/** Same limits the firmware enforces in setCredentials. */
export type WifiCredentialsError = "wifi_invalid_ssid" | "wifi_invalid_password";

export function validateWifiCredentials(
  ssid: string,
  password: string,
): WifiCredentialsError | null {
  if (ssid.length === 0 || ssid.length > 32) return "wifi_invalid_ssid";
  // Empty = open network; WPA2 passphrases are 8-63 characters.
  if (password.length > 63 || (password.length > 0 && password.length < 8)) {
    return "wifi_invalid_password";
  }
  return null;
}

/** Where the board can be reached after joining a network. */
export function deviceUrlForHostname(hostname: string): string {
  return `http://${hostname}.local/`;
}
