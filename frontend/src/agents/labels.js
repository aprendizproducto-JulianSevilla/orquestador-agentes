/**
 * Nombres visibles en español y clases de badge para los tres agentes del pipeline.
 * Los ids de rol coinciden con los valores que guardan las APIs de tareas y agentes.
 *
 * @param {string} role ANALISTA, DESARROLLADOR o QA.
 * @returns {string} Etiqueta visible.
 */
export const AGENT_LABELS = {
  ANALISTA: "Analista",
  DESARROLLADOR: "Desarrollador",
  QA: "QA",
};

export const AGENT_BADGES = {
  ANALISTA: "badge-analyst",
  DESARROLLADOR: "badge-developer",
  QA: "badge-qa",
};

export function agentLabel(role) {
  return AGENT_LABELS[role] || role;
}
