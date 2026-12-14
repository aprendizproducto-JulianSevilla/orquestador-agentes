/**
 * Loads the home panel summary.
 * The payload is the active project, the KPI counts, the three agents, and recent activity.
 *
 * @returns {Promise<object>} Panel summary from GET /api/panel.
 */
import { api } from "./http.js";

export function loadPanel() {
  return api("/api/panel");
}
