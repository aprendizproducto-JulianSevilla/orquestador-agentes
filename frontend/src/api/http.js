/**
 * fetch wrapper that sends cookies and the CSRF header on writes.
 * A problem+json body becomes ApiError with the server message.
 * JSON is parsed only when the response declares it.
 * VITE_API_URL prefixes /api, /oauth2, and /login/oauth2 when the UI is on another host.
 * An empty value keeps the Vite proxy and same-origin cookies.
 * @param {string} path API path beginning with /api.
 * @param {object} [options] Method, body, and extra headers.
 * @returns {Promise<any>} Parsed JSON, or null for an empty response.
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
