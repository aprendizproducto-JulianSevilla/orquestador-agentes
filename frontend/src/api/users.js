/**
 * Llamadas de cliente para las personas que pueden iniciar sesión.
 * Invitar, cambiar roles y quitar acceso son acciones de administrador.
 *
 * @param {object} body Correo, rol y contraseña inicial.
 * @returns {Promise<object|null>} La persona o null si la respuesta está vacía.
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
