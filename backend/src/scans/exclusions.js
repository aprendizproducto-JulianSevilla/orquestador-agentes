/**
 * Names the directories and files a scan must not read.
 * Skipped directories are node_modules, .git, and dist.
 * @param {string} name File or directory name, not a path.
 * @returns {boolean} Whether the scan should skip it.
 */
export function isExcludedDirectory(name) {
  return name === "node_modules" || name === ".git" || name === "dist";
}

export function isExcludedFile(name) {
  return name === ".env" || name.endsWith(".key") || name.endsWith(".pem");
}
