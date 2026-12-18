/**
 * Stub compartido de fetch para las pruebas de la página de chat.
 * Sesiones, hilos y scans viven en el objeto de estado que la página vuelve a consultar.
 * Quien solo lee nunca recibe la lista de sesiones desde este stub.
 */
import { vi } from "vitest";

export const project = {
  id: "p1",
  owner: "acme",
  name: "widget",
  repositoryUrl: "https://github.com/acme/widget",
  branch: "main",
  tokenConfigured: false,
  createdAt: "2026-12-01T00:00:00Z",
};

export function authSession(role) {
  return { id: "u1", email: "ada@example.com", displayName: "Ada", role, sessionId: "ses_abc" };
}

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json" },
  });
}

/**
 * @param {object} state Proyectos, sesiones, hilos, scan y respuesta mutables.
 * @returns {void}
 */
export function stubChat(state) {
  state.calls = [];
  state.sessions = state.sessions || [];
  state.threads = state.threads || {};
  vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
    const method = options.method || "GET";
    state.calls.push(`${method} ${url}`);
    if (url === "/api/auth/me") {
      return json(authSession(state.role || "ADMIN"));
    }
    if (url === "/api/projects") {
      return json(state.projects === undefined ? [project] : state.projects);
    }
    if (url === "/api/projects/p1/scans/latest") {
      return json(state.scan || { id: "s1", status: "COMPLETED", percent: 100, paths: [] });
    }
    if (url === "/api/projects/p1/sessions" && method === "POST") {
      const created = {
        id: "ses_new",
        projectId: "p1",
        title: "Nueva auditoría",
        userId: "u1",
        createdAt: "2026-12-15T12:00:00Z",
        updatedAt: "2026-12-15T12:00:00Z",
      };
      state.sessions.unshift(created);
      state.threads[created.id] = [];
      return json(created, 201);
    }
    if (method === "DELETE" && url.startsWith("/api/projects/p1/sessions/")) {
      const id = url.slice("/api/projects/p1/sessions/".length);
      const index = state.sessions.findIndex((item) => item.id === id);
      if (index >= 0) {
        state.sessions.splice(index, 1);
      }
      delete state.threads[id];
      return new Response(null, { status: 204 });
    }
    if (url === "/api/projects/p1/sessions") {
      return json(state.sessions);
    }
    const messages = /^\/api\/projects\/p1\/sessions\/([^/]+)\/messages$/.exec(url);
    if (messages && method === "GET") {
      return json(state.threads[messages[1]] || []);
    }
    if (method === "DELETE" && url.startsWith("/api/projects/p1/chat")) {
      const id = new URL(url, "http://local").searchParams.get("sessionId");
      if (id) {
        state.threads[id] = [];
      }
      state.cleared = true;
      return new Response(null, { status: 204 });
    }
    if (url === "/api/projects/p1/chat" && method === "POST") {
      const body = options.body ? JSON.parse(options.body) : {};
      const key = body.sessionId || state.sessions[0]?.id;
      if (state.reply && key) {
        state.threads[key] = [...(state.threads[key] || []), state.reply];
      }
      return json(state.reply, 201);
    }
    if (url === "/api/projects/p1/chat/briefing") {
      return json([]);
    }
    if (url === "/api/projects/p1/chat") {
      return json(state.readerMessages || []);
    }
    if (url === "/api/projects/p1/quality") {
      if (state.quality === false) {
        return json({ code: "quality_not_found", title: "Sin auditoría" }, 404);
      }
      return json(state.quality || { score: 80 });
    }
    if (url === "/api/projects/p1/quality/duplicates") {
      return json(state.duplicates ?? { percent: 7.93, pending: false });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  }));
}
