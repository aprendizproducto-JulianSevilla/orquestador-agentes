/**
 * Nombra directorios y archivos que un scan no debe leer.
 * Los directorios omitidos son node_modules, .git y dist.
 * @param {string} name Nombre de archivo o directorio, no una ruta.
 * @returns {boolean} Si el scan debe omitirlo.
 */
export function isExcludedDirectory(name) {
  return name === "node_modules" || name === ".git" || name === "dist";
}

export function isExcludedFile(name) {
  return name === ".env" || name.endsWith(".key") || name.endsWith(".pem");
}
