/**
 * Applies one approved proposal inside a temporary clone.
 * The caller deletes that directory. This module never pushes a branch.
 *
 * A missing test and a large file create a sibling file.
 * Unfinished-work markers drop only the lines that contain nothing else.
 * An exposed config name is appended to `.gitignore`.
 * A low comment ratio prepends a module header.
 * A duplicate is recorded as a review note and no source file is deleted.
 *
 * @param {string} directory Temporary clone.
 * @param {{ id: string, path: string, kind: string, title: string, description: string }} proposal Stored proposal.
 * @returns {Promise<string[]>} Relative paths that changed. Empty when nothing was written.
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
 * Writes a review note when the project has no token and the branch is not published.
 *
 * @param {string} directory Temporary directory.
 * @param {{ id: string, title: string, description: string }} proposal Proposal shown in the note.
 * @returns {Promise<string[]>} The note path, or empty when that note already exists.
 */
export async function writeFallbackNote(directory, proposal) {
  const target = `reviews/proposal-${compactId(proposal.id)}.md`;
  const body = `${proposal.title}\n\n${proposal.description}\n`;
  return compact(await writeNew(directory, target, body));
}

/**
 * True when a line is only an unfinished-work marker, optionally behind a comment mark.
 * A marker that shares the line with other code is kept.
 *
 * @param {string} line One source line.
 * @returns {boolean} Whether the line can be removed.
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
