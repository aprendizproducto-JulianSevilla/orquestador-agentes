/**
 * Recuerda el texto del README de un scan para el audit del chat y el PDF.
 * El texto permanece en memoria. MongoDB guarda paths y conteos, no el archivo.
 * Un proyecto local puede leerse de nuevo desde su carpeta cuando la nota ya no existe.
 * Solo se conserva README.md y solo los primeros 12000 caracteres.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { noteNodeFile } from "../quality/auditScope.js";

const notes = new Map();

/**
 * @param {string} scanId Scan que acaba de medir el workspace.
 * @param {{ path: string, text: string }|null|undefined} readme README capturado en memoria.
 */
export function keepScanNote(scanId, source) {
  const readme = source?.text ? source : source?.readme;
  const node = source?.nodeEvidence || null;
  if (readme?.text || node) {
    notes.set(String(scanId), { readme: readme?.text ? readme : null, node });
  }
}

/**
 * @param {string} scanId Scan cuya nota debe leerse una vez.
 * @returns {{ readme: { path: string, text: string } }|null} La nota y luego se elimina.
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
 * @param {string} repositoryUrl Campo del proyecto, que puede ser un directorio local.
 * @returns {Promise<{ path: string, text: string }|null>} README de esa carpeta.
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

const NODE_FILES = [
  "package.json", "backend/package.json", ".nvmrc", ".node-version", ".github/workflows/ci.yml",
];

/**
 * @param {string} repositoryUrl Carpeta local, nunca una URL de GitHub.
 * @returns {Promise<{ engines?: string, workflow?: string }|null>} Pins de Node, sin el texto del archivo.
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
