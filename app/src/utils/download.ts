function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 100);
}

export function downloadText(content: string, filename: string, mimeType = "text/plain") {
  triggerDownload(new Blob([content], { type: mimeType }), filename);
}

export function downloadJSON(data: unknown, filename: string) {
  const safeFilename = filename.toLowerCase().endsWith(".json") ? filename : `${filename}.json`;
  const json = JSON.stringify(data, null, 2);
  downloadText(json, safeFilename, "application/json");
}
