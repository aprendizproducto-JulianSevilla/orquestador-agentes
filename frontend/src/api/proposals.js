/**
 * Llamadas de cliente para listar, generar, decidir y aplicar propuestas de cambio.
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<object>} Lista de propuestas o la propuesta actualizada.
 */
import { api } from "./http.js";

export function listProposals(projectId) {
  return api(`/api/projects/${projectId}/proposals`);
}

export function generateProposals(projectId) {
  return api(`/api/projects/${projectId}/proposals/generate`, { method: "POST" });
}

export function decideProposal(projectId, proposalId, status) {
  return api(`/api/projects/${projectId}/proposals/${proposalId}`, {
    method: "PATCH",
    body: { status },
  });
}

export function applyProposal(projectId, proposalId) {
  return api(`/api/projects/${projectId}/proposals/${proposalId}/apply`, { method: "POST" });
}
