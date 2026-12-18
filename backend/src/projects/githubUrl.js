/**
 * Analiza una URL https de repositorio GitHub en owner, name y URL normalizada.
 * Un segmento `/tree/<rama>` en la URL fija branchFromUrl cuando está presente.
 * Se rechazan URLs SSH, query strings y segmentos con directorio padre.
 * @param {string} value URL introducida en el formulario de conexión.
 * @returns {{ owner: string, name: string, normalized: string, branchFromUrl: string|null }} Repositorio analizado.
 */
import { invalidRepository } from "../errors.js";

const URL_PATTERN = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;
const TREE_URL_PATTERN = /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/tree\/([^/?#]+)/i;
const BRANCH_PATTERN = /^[A-Za-z0-9._/-]+$/;

export function parseGitHubRepositoryUrl(raw) {
  if (raw == null || String(raw).trim() === "") {
    throw invalidRepository("La URL del repositorio es obligatoria.");
  }
  let value = String(raw).trim();
  let branchFromUrl = null;
  const tree = TREE_URL_PATTERN.exec(value);
  if (tree && isSegment(tree[1]) && isSegment(tree[2])) {
    branchFromUrl = normalizeBranch(decodeURIComponent(tree[3]));
    value = `https://github.com/${tree[1]}/${tree[2]}`;
  }
  if (value.includes("@") || value.includes("?") || value.includes("#") || value.includes("\\")) {
    throw invalidRepository("La URL del repositorio no es válida.");
  }
  const match = URL_PATTERN.exec(value);
  if (!match || !isSegment(match[1]) || !isSegment(match[2])) {
    throw invalidRepository("Usa una URL https de GitHub, como https://github.com/propietario/repo.");
  }
  return {
    owner: match[1],
    name: match[2],
    normalized: `https://github.com/${match[1]}/${match[2]}`,
    branchFromUrl,
  };
}

/** True cuando el proyecto debe clonar la rama por defecto del remoto. */
export function usesExplicitBranch(branch) {
  return branch != null && String(branch).trim() !== "" && String(branch).trim() !== "local";
}

/**
 * @param {string|null|undefined} branch Rama del formulario; vacío usa la por defecto del remoto.
 * @returns {string} Rama almacenada o "" para default-on-clone.
 */
export function normalizeBranchOptional(branch) {
  if (branch == null || String(branch).trim() === "") {
    return "";
  }
  return normalizeBranch(branch);
}

export function normalizeBranch(branch) {
  if (branch == null || String(branch).trim() === "") {
    throw invalidRepository("La rama es obligatoria.");
  }
  const value = String(branch).trim();
  if (value.length > 250
    || value.startsWith("/")
    || value.endsWith("/")
    || value.startsWith("-")
    || value.includes("..")
    || value.includes("//")
    || !BRANCH_PATTERN.test(value)) {
    throw invalidRepository("La rama no es válida.");
  }
  return value;
}

function isSegment(value) {
  return value !== "." && value !== ".." && !value.includes("..");
}