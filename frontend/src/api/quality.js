/**
 * Llamada de cliente que lee la última auditoría de calidad.
 * @param {string} projectId Id del proyecto.
 * @returns {Promise<object>} Puntuación y hallazgos.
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
