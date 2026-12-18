/**
 * Llamadas de cliente que listan y envían mensajes de chat de un proyecto.
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<object[]>} Mensajes en orden cronológico.
 */
import { api } from "./http.js";

export function listMessages(projectId) {
  return api(`/api/projects/${projectId}/chat`);
}

export function postMessage(projectId, body) {
  return api(`/api/projects/${projectId}/chat`, { method: "POST", body });
}

/**
 * @param {{ agent: string, message: string }} body Enfoque y mensaje escrito.
 * @returns {Promise<object>} Proyecto, scan y si debe seguir un briefing.
 */
export function commandChat(body) {
  return api("/api/chat", { method: "POST", body });
}

/**
 * @param {string} projectId Proyecto cuyo scan acaba de terminar.
 * @returns {Promise<object[]>} Mensajes de Coordinador, Dev y QA.
 */
export function requestBriefing(projectId, sessionId) {
  return api(`/api/projects/${projectId}/chat/briefing`, {
    method: "POST",
    body: sessionId ? { sessionId } : {},
  });
}

/**
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<object[]>} Hilos ordenados por actividad reciente.
 */
export function listSessions(projectId) {
  return api(`/api/projects/${projectId}/sessions`);
}

/**
 * @param {string} projectId Id del proyecto.
 * @param {string} [title] Título opcional. El servidor usa Nueva auditoría si está vacío.
 * @returns {Promise<object>} Hilo creado.
 */
export function createSession(projectId, title) {
  return api(`/api/projects/${projectId}/sessions`, { method: "POST", body: title ? { title } : {} });
}

/**
 * @param {string} projectId Id del proyecto.
 * @param {string} sessionId Id del hilo.
 * @returns {Promise<null>} Vacío cuando el servidor responde 204.
 */
export function deleteSession(projectId, sessionId) {
  return api(`/api/projects/${projectId}/sessions/${sessionId}`, { method: "DELETE" });
}

/**
 * @param {string} projectId Id del proyecto.
 * @param {string} sessionId Id del hilo.
 * @returns {Promise<object[]>} Mensajes solo de ese hilo.
 */
export function listSessionMessages(projectId, sessionId) {
  return api(`/api/projects/${projectId}/sessions/${sessionId}/messages`);
}

/**
 * Elimina todos los mensajes del chat abierto.
 * El proyecto y sus scans permanecen en el servidor.
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<null>} Vacío cuando el servidor responde 204.
 */
export function clearChatHistory(projectId, sessionId) {
  const suffix = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
  return api(`/api/projects/${projectId}/chat${suffix}`, { method: "DELETE" });
}
