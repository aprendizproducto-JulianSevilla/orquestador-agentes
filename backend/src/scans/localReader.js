/**
 * Copia una carpeta existente del servidor al workspace del scan.
 * La copia omite los mismos nombres que el scanner: node_modules, .git, dist, .env, .key y .pem.
 * La carpeta del llamador no se mueve. El scan borra solo la copia temporal.
 * Los enlaces simbólicos no se siguen para que la copia no salga de la carpeta.
 * Los bytes se copian para medición y no se escriben en MongoDB.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { isExcludedDirectory, isExcludedFile } from "./exclusions.js";

/**
 * @param {string} value Campo repository o ruta escrita en el chat.
 * @returns {Promise<boolean>} True cuando el valor es un directorio existente.
 */
export async function isLocalDirectory(value) {
  if (!value || /^https?:\/\//i.test(String(value))) {
    return false;
  }
  try {
    const stat = await fs.stat(String(value));
    return stat.isDirectory();
  } catch {
    return false;
  }
}

/**
 * @param {string} source Directorio existente en esta máquina.
 * @param {string} destination Directorio vacío creado para este scan.
 * @returns {Promise<void>} Se resuelve cuando se copian los archivos permitidos.
 */
export async function copyLocalWorkspace(source, destination) {
  const root = await fs.realpath(source);
  const stat = await fs.stat(root);
  if (!stat.isDirectory()) {
    throw new Error("local_not_directory");
  }
  await copyDir(root, destination);
}

async function copyDir(from, to) {
  await fs.mkdir(to, { recursive: true });
  const entries = await fs.readdir(from, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isSymbolicLink()) {
      continue;
    }
    const origin = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) {
      if (!isExcludedDirectory(entry.name)) {
        await copyDir(origin, target);
      }
      continue;
    }
    if (entry.isFile() && !isExcludedFile(entry.name)) {
      await fs.copyFile(origin, target);
    }
  }
}
