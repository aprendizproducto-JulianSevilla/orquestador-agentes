import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status >= 400 ? "application/problem+json" : "application/json" },
  });
}

const emptyPanel = {
  kpis: { activeExecutions: 0, completedToday: 0, meanCycleMinutes: null },
  agents: [
    { id: "ANALYST", name: "Analista", task: "Sin escaneo", percent: 0, queue: 0 },
    { id: "DEVELOPER", name: "Desarrollador", task: "Sin propuestas", percent: 0, queue: 0 },
    { id: "QA", name: "QA", task: "Sin auditoría", percent: 0, queue: 0 },
  ],
  activity: [],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("PanelPage", () => {
  it("shows an empty state when no project is connected", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/panel") {
        return json(emptyPanel);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Proyecto activo" })).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay proyectos conectados.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nueva ejecución" })).toBeDisabled();
    expect(screen.getByText("Todavía no hay actividad.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pipeline" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Proyectos" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cerrar sesión" })).toBeInTheDocument();
  });

  it("shows the newest project, the agent row, and a recent event", async () => {
    const at = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "MEMBER" });
      }
      if (url === "/api/panel") {
        return json({
          project: { id: "p1", owner: "acme", name: "widget", branch: "main" },
          kpis: { activeExecutions: 1, completedToday: 2, qaApproval: 80, meanCycleMinutes: 4 },
          agents: [
            { id: "ANALYST", name: "Analista", task: "Escaneando el repositorio", percent: 40, queue: 0 },
            { id: "DEVELOPER", name: "Desarrollador", task: "Hay propuestas pendientes", percent: 50, queue: 1 },
            { id: "QA", name: "QA", task: "Auditoría registrada", percent: 80, queue: 3 },
          ],
          activity: [{ id: "a1", at, label: "Escaneo completado" }],
        });
      }
      if (url === "/api/projects/p1/scans" && options.method === "POST") {
        return json({ id: "s1" }, 202);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("acme/widget")).toBeInTheDocument();
    expect(screen.getByText("Rama main")).toBeInTheDocument();
    expect(screen.getByText("los 3 agentes leen este proyecto")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cambiar en Informe" })).toHaveAttribute("href", "/informe");
    expect(screen.getByText("80%")).toBeInTheDocument();
    expect(screen.getByText("4 min")).toBeInTheDocument();
    expect(screen.getByText("Escaneo completado")).toBeInTheDocument();
    expect(screen.getByText("hace 5 min")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver todos los registros" })).toHaveAttribute("href", "/registros");
    expect(screen.getByRole("button", { name: "Nueva ejecución" })).toBeDisabled();
  });

  it("starts a scan when an administrator asks for a new run", async () => {
    document.cookie = "XSRF-TOKEN=test-token";
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/panel") {
        return json({
          ...emptyPanel,
          project: { id: "p1", owner: "acme", name: "widget", branch: "main" },
        });
      }
      if (url === "/api/projects/p1/scans" && options.method === "POST") {
        expect(options.headers["X-XSRF-TOKEN"]).toBe("test-token");
        return json({ id: "s1" }, 202);
      }
      throw new Error(`Unexpected ${options.method || "GET"} ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    renderApp();
    await screen.findByText("acme/widget");
    await userEvent.click(screen.getByRole("button", { name: "Nueva ejecución" }));

    expect(fetchMock).toHaveBeenCalledWith("/api/projects/p1/scans", expect.objectContaining({ method: "POST" }));
  });
});
