/**
 * Carga el resumen del panel de inicio.
 * El payload incluye el proyecto activo, los KPI, los tres agentes y la actividad reciente.
 *
 * @returns {Promise<object>} Resumen del panel desde GET /api/panel.
 */
import { api } from "./http.js";

export function loadPanel() {
  return api("/api/panel");
}
