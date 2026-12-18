/**
 * Llamadas de cliente que leen el informe y lo descargan en Markdown o PDF.
 * La descarga usa el nombre de archivo de la cabecera Content-Disposition cuando está presente.
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<object>} JSON del informe o descarga blob.
 */
import { api, apiCredentials, apiUrl } from "./http.js";

export function getReport(projectId) {
  return api(`/api/projects/${projectId}/report`);
}

export function listScanHistory(projectId) {
  return api(`/api/projects/${projectId}/scans`);
}

export async function downloadReport(projectId, format) {
  const response = await fetch(apiUrl(`/api/projects/${projectId}/report/${format}`), {
    credentials: apiCredentials(),
    headers: { Accept: format === "pdf" ? "application/pdf" : "text/markdown" },
  });
  if (!response.ok) {
    throw new Error("No se pudo descargar el informe.");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename(response.headers.get("Content-Disposition"), format);
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function filename(disposition, format) {
  const match = disposition?.match(/filename="([^"]+)"/);
  return match?.[1] || `informe.${format === "pdf" ? "pdf" : "md"}`;
}
