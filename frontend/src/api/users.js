/**
 * Client calls for the people who can sign in.
 * Invite, role changes, and removal are administrator actions.
 *
 * @param {object} body Email, role, and initial password.
 * @returns {Promise<object|null>} The person, or null when the response is empty.
 */
import { api } from "./http.js";

export function listUsers() {
  return api("/api/users");
}

export function inviteUser(body) {
  return api("/api/users", { method: "POST", body });
}

export function updateUserRole(id, role) {
  return api(`/api/users/${id}`, { method: "PATCH", body: { role } });
}

export function removeUser(id) {
  return api(`/api/users/${id}`, { method: "DELETE" });
}
