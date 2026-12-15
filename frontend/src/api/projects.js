/**
 * Client calls for projects and scans, including the scan event stream.
 * openScanEvents subscribes to Server-Sent Events and closes the stream on return.
 * @param {string} projectId Project id.
 * @returns {Promise<object>} The resource returned by the API.
 */
import { ApiError, api, apiCredentials, apiUrl } from "./http.js";

export function listProjects() {
  return api("/api/projects");
}

export function connectProject(body) {
  return api("/api/projects", { method: "POST", body });
}

export function deleteProject(id) {
  return api(`/api/projects/${id}`, { method: "DELETE" });
}

export function startScan(projectId) {
  return api(`/api/projects/${projectId}/scans`, { method: "POST" });
}

export async function latestScan(projectId) {
  try {
    return await api(`/api/projects/${projectId}/scans/latest`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export function openScanEvents(projectId, scanId, handlers) {
  const source = new EventSource(
    apiUrl(`/api/projects/${projectId}/scans/${scanId}/events`),
    apiCredentials() === "include" ? { withCredentials: true } : undefined,
  );
  let closed = false;
  const finish = (handler, event) => {
    if (closed) {
      return;
    }
    closed = true;
    handler(JSON.parse(event.data));
    source.close();
  };
  source.addEventListener("progress", (event) => {
    if (!closed) {
      handlers.onProgress(JSON.parse(event.data));
    }
  });
  source.addEventListener("completed", (event) => finish(handlers.onCompleted, event));
  source.addEventListener("failed", (event) => finish(handlers.onFailed, event));
  source.onerror = () => {
    if (closed) {
      return;
    }
    closed = true;
    source.close();
    handlers.onError?.();
  };
  return () => {
    closed = true;
    source.close();
  };
}
