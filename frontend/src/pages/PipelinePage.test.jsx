import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthProvider.jsx";
import { PipelinePage } from "./PipelinePage.jsx";

function SignedIn({ children }) {
  const { user, loading } = useAuth();
  if (loading || !user) {
    return null;
  }
  return children;
}

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <SignedIn>
            <PipelinePage />
          </SignedIn>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const task = {
  id: "t1",
  code: "#1",
  title: "Arreglar el widget",
  stage: "DESARROLLO",
  status: "Pendiente aprobación",
  assignee: "DESARROLLADOR",
  requireApproval: true,
  iteration: "1 de 3",
  branch: "fix/qa-aaaaaaaaaaaa",
  paused: false,
  createdByName: "Propuesta",
  artifacts: ["src/Widget.js"],
  changesSummary: { files: 1, additions: 2, deletions: 0, qaPassed: 1, qaTotal: 2 },
  handoffs: [{ agent: "DESARROLLADOR", summary: "Arreglar el widget", timestamp: new Date().toISOString() }],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("PipelinePage", () => {
  it("shows the board, the detail, and creates a task", async () => {
    document.cookie = "XSRF-TOKEN=test-token";
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/tasks" && (!options.method || options.method === "GET")) {
        return json({
          project: { id: "p1", owner: "acme", name: "widget", branch: "main" },
          tasks: [task],
        });
      }
      if (url === "/api/tasks/t1/action" && options.method === "PATCH") {
        expect(JSON.parse(options.body).action).toBe("approve");
        return json({ ...task, stage: "COMPLETADO", status: "Aprobada" });
      }
      if (url === "/api/tasks" && options.method === "POST") {
        expect(JSON.parse(options.body).title).toBe("Nueva revisión");
        return json({ ...task, id: "t2", title: "Nueva revisión", stage: "ANALISIS" }, 201);
      }
      throw new Error(`Unexpected ${options.method || "GET"} ${url}`);
    }));

    renderApp();
    expect(await screen.findByRole("heading", { name: /Análisis/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Desarrollo/ })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: /Arreglar el widget/ }));
    expect(await screen.findByRole("heading", { name: "Cambios pendientes de tu aprobación" })).toBeInTheDocument();
    expect(screen.getByText("Nada se aplica al proyecto sin tu aprobación.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Aprobar cambios" }));

    await userEvent.click(screen.getByRole("button", { name: "Volver al tablero" }));
    await userEvent.click(screen.getByRole("button", { name: "+ Nueva tarea" }));
    await userEvent.type(screen.getByLabelText("Título"), "Nueva revisión");
    await userEvent.type(screen.getByLabelText("Qué debe lograr"), "Debe quedar registrada.");
    await userEvent.click(screen.getByRole("button", { name: "Crear tarea" }));
    expect(await screen.findByRole("heading", { name: /Análisis/ })).toBeInTheDocument();
  });
});
