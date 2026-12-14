/**
 * Client calls for the pipeline board.
 * loadTasks returns the active project and its tasks, including linked proposals.
 *
 * @param {object} body Title, description, agents, and whether approval is required.
 * @returns {Promise<object>} The task or the board.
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
