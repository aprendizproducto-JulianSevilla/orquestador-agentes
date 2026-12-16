/**
 * Parses an https GitHub repository URL into owner, name, and a normalized URL.
 * A `/tree/<rama>` segment in the URL sets branchFromUrl when present.
 * SSH URLs, query strings, and parent-directory segments are rejected.
 * @param {string} value URL entered in the connection form.
 * @returns {{ owner: string, name: string, normalized: string, branchFromUrl: string|null }} Parsed repository.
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

/** True when the project should clone the remote default branch. */
export function usesExplicitBranch(branch) {
  return branch != null && String(branch).trim() !== "" && String(branch).trim() !== "local";
}

/**
 * @param {string|null|undefined} branch Branch from the form; empty uses the remote default.
 * @returns {string} Stored branch or "" for default-on-clone.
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