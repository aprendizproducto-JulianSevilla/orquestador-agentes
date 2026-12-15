/**
 * Client call that reads the latest quality audit.
 * @param {string} projectId Project id.
 * @returns {Promise<object>} Score and findings.
 */
import { ApiError, api } from "./http.js";

export function getDuplicates(projectId) {
  return api(`/api/projects/${projectId}/quality/duplicates`);
}

export async function getQuality(projectId) {
  try {
    return await api(`/api/projects/${projectId}/quality`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404 && error.problem?.code === "quality_not_found") {
      return null;
    }
    throw error;
  }
}
