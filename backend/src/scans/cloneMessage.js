/**
 * Convierte errores crudos de clone en una cadena breve segura en español sin secretos.
 * @param {string} message Mensaje crudo de git o isomorphic-git.
 * @param {string|null} token Token del proyecto si se usó para auth.
 * @returns {string} Detalle saneado para SSE y filas de audit.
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
 * @param {unknown} error Fallo de clone de isomorphic-git.
 * @param {string|null} token Token descifrado opcional.
 * @returns {string} Mensaje saneado.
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