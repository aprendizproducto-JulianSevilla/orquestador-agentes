export function isExcludedDirectory(name) {
  return name === "node_modules" || name === ".git" || name === "dist";
}

export function isExcludedFile(name) {
  return name === ".env" || name.endsWith(".key") || name.endsWith(".pem");
}
