import { api } from "./http.js";

export function listMessages(projectId) {
  return api(`/api/projects/${projectId}/chat`);
}

export function postMessage(projectId, body) {
  return api(`/api/projects/${projectId}/chat`, { method: "POST", body });
}
