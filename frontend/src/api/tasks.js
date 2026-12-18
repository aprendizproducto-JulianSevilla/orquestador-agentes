/**
 * Llamadas de cliente para el tablero del pipeline.
 * loadTasks devuelve el proyecto activo y sus tareas, incluidas las propuestas vinculadas.
 *
 * @param {object} body Título, descripción, agentes y si requiere aprobación.
 * @returns {Promise<object>} La tarea o el tablero.
 */
import { api } from "./http.js";

export function loadTasks() {
  return api("/api/tasks");
}

export function createTask(body) {
  return api("/api/tasks", { method: "POST", body });
}

export function actOnTask(id, action) {
  return api(`/api/tasks/${id}/action`, { method: "PATCH", body: { action } });
}
