/**
 * Etiqueta de rama para la UI antes de que el backend confirme el default remoto.
 * @param {object|null} project Proyecto conectado de la API.
 * @param {object|null} scan Último scan cuando la rama aún puede estar resolviéndose.
 * @returns {string} Rama legible para cabeceras y paneles.
 */
export function projectBranchLabel(project, scan = null) {
  const branch = String(project?.branch || "").trim();
  if (branch && branch !== "local") {
    return branch;
  }
  if (scan?.status === "RUNNING") {
    return "por defecto (clonando…)";
  }
  return "por defecto";
}