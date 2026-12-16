/**
 * Branch label for the UI before the backend confirms the remote default.
 * @param {object|null} project Connected project from the API.
 * @param {object|null} scan Latest scan when the branch may still be resolving.
 * @returns {string} Human-readable branch for headers and panels.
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