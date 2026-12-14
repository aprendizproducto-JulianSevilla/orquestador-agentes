/**
 * Client calls that list, generate, decide, and apply change proposals.
 * @param {string} projectId Project id.
 * @returns {Promise<object>} The proposal list or the updated proposal.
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
