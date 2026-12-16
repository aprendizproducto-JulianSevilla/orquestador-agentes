/**
 * Remembers the README text from a scan for the chat audit and the PDF.
 * The text stays in memory. MongoDB keeps paths and counts, not the file.
 * A local project can be read again from its folder when the note is already gone.
 * Only README.md is kept, and only the first 12000 characters.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { noteNodeFile } from "../quality/auditScope.js";

const notes = new Map();

/**
 * @param {string} scanId Scan that just measured the workspace.
 * @param {{ path: string, text: string }|null|undefined} readme README captured in memory.
 */
export function keepScanNote(scanId, source) {
  const readme = source?.text ? source : source?.readme;
  const node = source?.nodeEvidence || null;
  if (readme?.text || node) {
    notes.set(String(scanId), { readme: readme?.text ? readme : null, node });
  }
}

/**
 * @param {string} scanId Scan whose note should be read once.
 * @returns {{ readme: { path: string, text: string } }|null} The note, then removed.
 */
export function peekScanNote(scanId) {
  return notes.get(String(scanId)) || null;
}

export function takeScanNote(scanId) {
  const note = peekScanNote(scanId);
  notes.delete(String(scanId));
  return note;
}

/**
 * @param {string} repositoryUrl Project field, which may be a local directory.
 * @returns {Promise<{ path: string, text: string }|null>} README from that folder.
 */
export async function readLocalReadme(repositoryUrl) {
  if (!repositoryUrl || /^https?:\/\//i.test(repositoryUrl)) {
    return null;
  }
  try {
    const text = await fs.readFile(path.join(repositoryUrl, "README.md"), "utf8");
    return { path: "README.md", text: text.slice(0, 12000) };
  } catch {
    return null;
  }
}

const NODE_FILES = ["package.json", "backend/package.json", "frontend/package.json", ".nvmrc", ".github/workflows/ci.yml"];

/**
 * @param {string} repositoryUrl Local folder, never a GitHub URL.
 * @returns {Promise<{ engines?: string, workflow?: string }|null>} Node pins, without the file text.
 */
export async function readLocalNodeEvidence(repositoryUrl) {
  if (!repositoryUrl || /^https?:\/\//i.test(repositoryUrl)) {
    return null;
  }
  const evidence = {};
  for (const relative of NODE_FILES) {
    try {
      noteNodeFile(relative, await fs.readFile(path.join(repositoryUrl, relative)), evidence);
    } catch {
      // A missing manifest does not declare a Node version.
    }
  }
  return evidence.engines || evidence.workflow || evidence.nvm ? evidence : null;
}
