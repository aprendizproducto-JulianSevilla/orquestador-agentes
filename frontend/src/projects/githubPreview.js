/**
 * Comprueba que una URL de conexión parece un repositorio de GitHub por https.
 * No llama a GitHub; solo acepta la misma forma que guarda el backend.
 *
 * @param {string} value URL del formulario.
 * @returns {{ owner: string, name: string }|null} Owner y name, o null si se rechaza la URL.
 */
const PATTERN = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

export function previewGitHubUrl(value) {
  const text = String(value || "").trim();
  if (!text || text.includes("@") || text.includes("?") || text.includes("#") || text.includes("..")) {
    return null;
  }
  const match = PATTERN.exec(text);
  if (!match) {
    return null;
  }
  return { owner: match[1], name: match[2] };
}
