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

/**
 * @param {{ agent: string, message: string }} body Focus and the typed message.
 * @returns {Promise<object>} Project, scan, and whether a briefing should follow.
 */
export function commandChat(body) {
  return api("/api/chat", { method: "POST", body });
}

/**
 * @param {string} projectId Project whose scan just finished.
 * @returns {Promise<object[]>} Coordinador, Dev, and QA messages.
 */
export function requestBriefing(projectId, sessionId) {
  return api(`/api/projects/${projectId}/chat/briefing`, {
    method: "POST",
    body: sessionId ? { sessionId } : {},
  });
}

/**
 * @param {string} projectId Project id.
 * @returns {Promise<object[]>} Threads ordered by recent activity.
 */
export function listSessions(projectId) {
  return api(`/api/projects/${projectId}/sessions`);
}

/**
 * @param {string} projectId Project id.
 * @param {string} [title] Optional title. The server uses Nueva auditoría when it is empty.
 * @returns {Promise<object>} The created thread.
 */
export function createSession(projectId, title) {
  return api(`/api/projects/${projectId}/sessions`, { method: "POST", body: title ? { title } : {} });
}

/**
 * @param {string} projectId Project id.
 * @param {string} sessionId Thread id.
 * @returns {Promise<null>} Empty when the server answers 204.
 */
export function deleteSession(projectId, sessionId) {
  return api(`/api/projects/${projectId}/sessions/${sessionId}`, { method: "DELETE" });
}

/**
 * @param {string} projectId Project id.
 * @param {string} sessionId Thread id.
 * @returns {Promise<object[]>} Messages of that thread only.
 */
export function listSessionMessages(projectId, sessionId) {
  return api(`/api/projects/${projectId}/sessions/${sessionId}/messages`);
}

/**
 * Removes every message of the open chat.
 * The project and its scans stay on the server.
 * @param {string} projectId Project id.
 * @returns {Promise<null>} Empty when the server answers 204.
 */
export function clearChatHistory(projectId, sessionId) {
  const suffix = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
  return api(`/api/projects/${projectId}/chat${suffix}`, { method: "DELETE" });
}
