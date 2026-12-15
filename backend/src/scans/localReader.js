/**
 * Copies an existing server folder into the scan workspace.
 * The copy skips the same names the scanner skips: node_modules, .git, dist, .env, .key, and .pem.
 * The caller's folder stays in place. The scan deletes only the temporary copy.
 * Symbolic links are left behind so the copy cannot walk outside the folder.
 * File bytes are copied for measurement and are not written to MongoDB.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { isExcludedDirectory, isExcludedFile } from "./exclusions.js";

/**
 * @param {string} value Repository field or a path typed in the chat.
 * @returns {Promise<boolean>} True when the value is an existing directory.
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
 * @param {string} source Existing directory on this machine.
 * @param {string} destination Empty directory created for this scan.
 * @returns {Promise<void>} Resolves when the allowed files are copied.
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
