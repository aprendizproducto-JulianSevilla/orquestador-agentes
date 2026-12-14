/**
 * Spanish names and badge classes for the three pipeline agents.
 * The role ids match the values stored by the task and agent APIs.
 *
 * @param {string} role ANALISTA, DESARROLLADOR, or QA.
 * @returns {string} The visible name.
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
