/**
 * Client calls that list and post chat messages for one project.
 * @param {string} projectId Project id.
 * @returns {Promise<object[]>} Messages in chronological order.
 */
import { api } from "./http.js";

export function listMessages(projectId) {
  return api(`/api/projects/${projectId}/chat`);
}

export function postMessage(projectId, body) {
  return api(`/api/projects/${projectId}/chat`, { method: "POST", body });
}
