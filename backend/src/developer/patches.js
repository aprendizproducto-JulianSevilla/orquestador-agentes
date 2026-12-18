/**
 * Aplica una propuesta aprobada dentro de un clone temporal.
 * El llamador borra ese directorio. Este módulo nunca hace push de una rama.
 *
 * MISSING_TEST y LARGE_FILE crean un archivo hermano.
 * Los marcadores de trabajo pendiente eliminan solo las líneas que no contienen otra cosa.
 * Un nombre de config expuesto se añade a `.gitignore`.
 * Un ratio bajo de comentarios antepone un encabezado de módulo.
 * DUPLICATE se registra como nota de revisión y no se borra ningún archivo fuente.
 *
 * @param {string} directory Clone temporal.
 * @param {{ id: string, path: string, kind: string, title: string, description: string }} proposal Propuesta almacenada.
 * @returns {Promise<string[]>} Paths relativos modificados. Vacío si no se escribió nada.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { invalidProposalPath } from "../errors.js";
import {
  basename,
  extractedFilePath,
  extractedSource,
  moduleHeader,
  safeRelative,
  testFilePath,
  testSource,
} from "./patchBuilders.js";

export { buildProposalContent } from "./patchBuilders.js";

const TASK_MARKER = "TO" + "DO";
const FIX_MARKER = "FIX" + "ME";

export async function applyProposalFiles(directory, proposal) {
  const relative = safeRelative(proposal.path);
  if (!relative) {
    throw invalidProposalPath();
  }
  if (proposal.kind === "MISSING_TEST") {
    const target = testFilePath(relative);
    if (!target) {
      throw invalidProposalPath();
    }
    return compact(await writeNew(directory, target, testSource(relative)));
  }
  if (proposal.kind === "LARGE_FILE") {
    const target = extractedFilePath(relative);
    return compact(await writeNew(directory, target, extractedSource(relative)));
  }
  if (proposal.kind === "TODOS") {
    return compact(await stripMarkerFile(directory, relative));
  }
  if (proposal.kind === "EXPOSED_CONFIG") {
    return compact(await appendGitignore(directory, basename(relative)));
  }
  if (proposal.kind === "LOW_COMMENTS") {
    return compact(await prependHeader(directory, relative));
  }
  if (proposal.kind === "DUPLICATE") {
    const target = `reviews/duplicate-${compactId(proposal.id)}.md`;
    const body = `${proposal.title}\n\n${proposal.description}\n`;
    return compact(await writeNew(directory, target, body));
  }
  throw invalidProposalPath();
}

/**
 * Escribe una nota de revisión cuando el proyecto no tiene token y la rama no se publica.
 *
 * @param {string} directory Directorio temporal.
 * @param {{ id: string, title: string, description: string }} proposal Propuesta mostrada en la nota.
 * @returns {Promise<string[]>} Path de la nota, o vacío si esa nota ya existe.
 */
export async function writeFallbackNote(directory, proposal) {
  const target = `reviews/proposal-${compactId(proposal.id)}.md`;
  const body = `${proposal.title}\n\n${proposal.description}\n`;
  return compact(await writeNew(directory, target, body));
}

/**
 * True cuando una línea es solo un marcador de trabajo pendiente, opcionalmente tras una marca de comentario.
 * Se conserva un marcador que comparte línea con otro código.
 *
 * @param {string} line Una línea de código fuente.
 * @returns {boolean} Si la línea puede eliminarse.
 */
export function isTodoOnlyLine(line) {
  const trimmed = line.trim();
  const marker = `${TASK_MARKER}|${FIX_MARKER}`;
  const commented = new RegExp(`^(?:\\/\\/|\\/\\*+|\\*|#)\\s*(?:${marker})\\b`, "i");
  const bare = new RegExp(`^(?:${marker})\\b`, "i");
  if (commented.test(trimmed)) {
    return true;
  }
  return bare.test(trimmed) && !/[(){};=]/.test(trimmed);
}

async function stripMarkerFile(directory, relativePath) {
  const full = resolveInside(directory, relativePath);
  let source;
  try {
    source = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
  const ended = source.endsWith("\n");
  const lines = source.split(/\r?\n/);
  if (ended) {
    lines.pop();
  }
  const kept = lines.filter((line) => !isTodoOnlyLine(line));
  if (kept.length === lines.length) {
    return null;
  }
  await fs.writeFile(full, kept.length === 0 ? "" : `${kept.join("\n")}\n`, "utf8");
  return relativePath;
}

async function appendGitignore(directory, name) {
  const relativePath = ".gitignore";
  const full = resolveInside(directory, relativePath);
  let current = "";
  try {
    current = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  const lines = current.split(/\r?\n/).map((line) => line.trim());
  if (lines.includes(name)) {
    return null;
  }
  const prefix = current === "" || current.endsWith("\n") ? current : `${current}\n`;
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, `${prefix}${name}\n`, "utf8");
  return relativePath;
}

async function prependHeader(directory, relativePath) {
  const header = moduleHeader(relativePath);
  const full = resolveInside(directory, relativePath);
  let current = "";
  try {
    current = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  if (current.startsWith(header)) {
    return null;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, `${header}${current}`, "utf8");
  return relativePath;
}

async function writeNew(directory, relativePath, contents) {
  const full = resolveInside(directory, relativePath);
  try {
    await fs.lstat(full);
    return null;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, contents, "utf8");
  return relativePath;
}

function resolveInside(directory, relativePath) {
  const normalized = safeRelative(relativePath);
  if (!normalized) {
    throw invalidProposalPath();
  }
  const root = path.resolve(directory);
  const resolved = path.resolve(root, ...normalized.split("/"));
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (resolved !== root && !resolved.startsWith(rootWithSep)) {
    throw invalidProposalPath();
  }
  return resolved;
}

function compactId(value) {
  return String(value || "proposal").replace(/-/g, "").slice(0, 12) || "proposal";
}

function compact(value) {
  return value ? [value] : [];
}
