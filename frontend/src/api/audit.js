/**
 * Carga eventos de auditoría filtrados y los minutos estimados por agente.
 * Filtros vacíos piden todos los agentes y todos los niveles.
 *
 * @param {{ agent?: string, level?: string, q?: string }} filters Filtros de la pantalla.
 * @returns {Promise<object>} Eventos y timeByAgent.
 */
import { api } from "./http.js";

export function loadAudit({ agent = "TODOS", level = "TODOS", q = "" } = {}) {
  const params = new URLSearchParams();
  if (agent !== "TODOS") {
    params.set("agent", agent);
  }
  if (level !== "TODOS") {
    params.set("level", level);
  }
  if (q.trim()) {
    params.set("q", q.trim());
  }
  const query = params.toString();
  return api(`/api/audit${query ? `?${query}` : ""}`);
}
