/**
 * Checks that a connection URL looks like an https GitHub repository.
 * This does not call GitHub. It only accepts the same shape the backend stores.
 *
 * @param {string} value URL from the form.
 * @returns {{ owner: string, name: string }|null} Owner and name, or null when the URL is rejected.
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
