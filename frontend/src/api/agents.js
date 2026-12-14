/**
 * Client calls for the agent configuration screen.
 * saveAgents sends instructions, models, exclusions, and an optional new token.
 * The response never includes the token value.
 *
 * @param {object} body Agents, patterns, and an optional token.
 * @returns {Promise<object>} The stored configuration.
 */
import { api } from "./http.js";

export function loadAgents() {
  return api("/api/agents");
}

export function saveAgents(body) {
  return api("/api/agents", { method: "PUT", body });
}
