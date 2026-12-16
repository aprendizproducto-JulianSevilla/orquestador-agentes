/**
 * Turns raw clone errors into a short Spanish-safe string without secrets.
 * @param {string} message Raw git or isomorphic-git message.
 * @param {string|null} token Project token if one was used for auth.
 * @returns {string} Sanitized detail for SSE and audit rows.
 */
export function sanitizeCloneMessage(message, token) {
  let text = String(message || "").trim().replace(/\s+/g, " ");
  if (token) {
    text = text.split(token).join("[token]");
  }
  text = text.replace(/x-access-token:[^\s@/]+/gi, "x-access-token:[redactado]");
  text = text.replace(/https?:\/\/[^@\s]+@[^\s]+/gi, (url) => url.replace(/:\/\/[^@]+@/, "://[redactado]@"));
  text = text.replace(/ghp_[A-Za-z0-9]+/g, "[token]");
  text = text.replace(/github_pat_[A-Za-z0-9_]+/g, "[token]");
  return (text || "No se pudo clonar el repositorio.").slice(0, 500);
}

/**
 * @param {unknown} error Clone failure from isomorphic-git.
 * @param {string|null} token Optional decrypted token.
 * @returns {string} Sanitized message.
 */
export function cloneErrorDetail(error, token) {
  const parts = [];
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    parts.push(String(current.message || ""));
    const next = current.cause;
    current = next && next !== current ? next : null;
  }
  return sanitizeCloneMessage(parts.join(" ").trim(), token);
}