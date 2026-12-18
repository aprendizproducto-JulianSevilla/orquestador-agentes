/**
 * Llamadas de cliente para la pantalla de configuración de agentes.
 * saveAgents envía instrucciones, modelos, exclusiones y un token nuevo opcional.
 * La respuesta nunca incluye el valor del token.
 *
 * @param {object} body Agentes, patrones y un token opcional.
 * @returns {Promise<object>} Configuración almacenada.
 */
import { api } from "./http.js";

export function loadAgents() {
  return api("/api/agents");
}

export function saveAgents(body) {
  return api("/api/agents", { method: "PUT", body });
}
