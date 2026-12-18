/**
 * Detecta si un mensaje del chat nombra un repositorio o una carpeta local.
 * Una URL de GitHub o un par owner/repo sin más se registra con la rama remota por defecto.
 * Una ruta absoluta o de Windows es carpeta local solo si ese directorio existe.
 * Una pregunta normal devuelve null y el chat responde con el escaneo actual.
 * Nombres de archivo como src/App.java siguen siendo preguntas, no repositorios.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { validationError } from "../errors.js";
import { parseGitHubRepositoryUrl } from "../projects/githubUrl.js";

const SHORT_REPO = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/;
const SOURCE_FILE = /\.(js|jsx|mjs|cjs|ts|tsx|py|java|css|md|json|yml|yaml|html|xml|txt)$/i;

/**
 * @param {string} message Texto que envió el usuario.
 * @returns {Promise<object|null>} Objetivo github o local, o null si es una pregunta.
 */
export async function detectTarget(message) {
  const text = String(message || "").trim();
  if (/^https:\/\/github\.com\//i.test(text)) {
    return githubFromUrl(text);
  }
  const short = githubFromShort(text);
  if (short) {
    return short;
  }
  if (!looksLikeLocalPath(text)) {
    return null;
  }
  return localFolder(text);
}

function githubFromUrl(text) {
  try {
    const parsed = parseGitHubRepositoryUrl(text);
    return {
      kind: "github",
      owner: parsed.owner,
      name: parsed.name,
      normalized: parsed.normalized,
      branch: parsed.branchFromUrl || "",
    };
  } catch {
    throw validationError([{ field: "message", message: "La URL de GitHub no es válida." }]);
  }
}

function githubFromShort(text) {
  const match = SHORT_REPO.exec(text);
  if (!match || SOURCE_FILE.test(match[2]) || match[1] === "." || match[2] === "." || match[1] === ".." || match[2] === "..") {
    return null;
  }
  return {
    kind: "github",
    owner: match[1],
    name: match[2],
    normalized: `https://github.com/${match[1]}/${match[2]}`,
    branch: "",
  };
}

function looksLikeLocalPath(text) {
  if (!text || text.length > 500 || text.includes("\0")) {
    return false;
  }
  return /^[A-Za-z]:[\\/]/.test(text) || text.startsWith("/") || text.startsWith("\\\\");
}

async function localFolder(text) {
  const resolved = path.resolve(text);
  let stat;
  try {
    stat = await fs.stat(resolved);
  } catch {
    throw validationError([{ field: "message", message: "No encontramos esa carpeta." }]);
  }
  if (!stat.isDirectory()) {
    throw validationError([{ field: "message", message: "Esa ruta no es una carpeta." }]);
  }
  const base = path.basename(resolved);
  return { kind: "local", path: resolved, name: base || "carpeta" };
}
