/**
 * Loads filtered audit events and the minutes estimated for each agent.
 * Empty filters ask for every agent and every level.
 *
 * @param {{ agent?: string, level?: string, q?: string }} filters Screen filters.
 * @returns {Promise<object>} Events and timeByAgent.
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
