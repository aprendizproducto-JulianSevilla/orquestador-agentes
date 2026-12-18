/**
 * Envoltorio de fetch que envía cookies y la cabecera CSRF en escrituras.
 * Un cuerpo problem+json se convierte en ApiError con el mensaje del servidor.
 * El JSON se parsea solo cuando la respuesta lo declara.
 * VITE_API_URL antepone /api, /oauth2 y /login/oauth2 cuando la UI vive en otro host.
 * Un valor vacío mantiene el proxy de Vite y las cookies del mismo origen.
 * @param {string} path Ruta de API que comienza con /api.
 * @param {object} [options] Verbo HTTP, cuerpo y cabeceras extra.
 * @returns {Promise<any>} JSON parseado o null si la respuesta está vacía.
 */
const API_BASE = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export function apiUrl(path) {
  if (path.startsWith("/api") || path.startsWith("/oauth2") || path.startsWith("/login/oauth2")) {
    return `${API_BASE}${path}`;
  }
  return path;
}

export function apiCredentials() {
  return API_BASE ? "include" : "same-origin";
}

export class ApiError extends Error {
  constructor(message, status, problem) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

export async function api(path, { method = "GET", body } = {}) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (method !== "GET" && method !== "HEAD") {
    const csrf = readCookie("XSRF-TOKEN");
    if (csrf) {
      headers["X-XSRF-TOKEN"] = csrf;
    }
  }
  const response = await fetch(apiUrl(path), {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: apiCredentials(),
    cache: "no-store",
  });
  if (response.status === 204) {
    return null;
  }
  const payload = await readPayload(response);
  if (!response.ok) {
    throw new ApiError(payload?.detail || "No se pudo completar la solicitud.", response.status, payload);
  }
  return payload;
}

export function readCookie(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  if (!match) {
    return null;
  }
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

async function readPayload(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
