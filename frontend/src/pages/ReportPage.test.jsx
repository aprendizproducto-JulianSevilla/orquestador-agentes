import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";

const project = {
  id: "p1",
  owner: "acme",
  name: "widget",
  repositoryUrl: "https://github.com/acme/widget",
  branch: "main",
  tokenConfigured: false,
  createdAt: "2026-12-01T00:00:00Z",
};

const report = {
  projectId: "p1",
  owner: "acme",
  name: "widget",
  branch: "main",
  overallPercent: 25,
  areas: [
    { id: "ANALYSIS", label: "Análisis", weightPercent: 25, percent: 100 },
    { id: "DEVELOPMENT", label: "Desarrollo", weightPercent: 50, percent: 0 },
    { id: "QA", label: "QA", weightPercent: 25, percent: 0 },
  ],
  done: ["Escaneo completado: 4 archivos leídos y 1 omitido."],
  pending: ["El desarrollo todavía no tiene tareas.", "QA todavía no tiene revisión."],
  risks: ["No hay riesgos registrados."],
  history: [],
};

const scans = [{
  id: "s1",
  status: "COMPLETED",
  percent: 100,
  filesRead: 4,
  filesSkipped: 1,
  startedAt: "2026-01-02T00:00:00Z",
  finishedAt: "2026-01-02T00:01:00Z",
}];

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/informe"]}>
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

function session(role) {
  return { id: "u1", email: "ada@example.com", displayName: "Ada", role };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ReportPage", () => {
  it("shows an empty state when no project is connected", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("ADMIN"));
      }
      if (url === "/api/projects") {
        return json([]);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Informe" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Repositorio de GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Carpeta local" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Descargar texto" })).not.toBeInTheDocument();
  });

  it("shows the weighted progress, the facts and the earlier scans", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("READONLY"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/report") {
        return json(report);
      }
      if (url === "/api/projects/p1/scans") {
        return json(scans);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("Escaneo completado: 4 archivos leídos y 1 omitido.")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Avance general" })).toHaveAttribute("aria-valuenow", "25");
    expect(screen.getByRole("progressbar", { name: "Desarrollo" })).toHaveAttribute("aria-valuenow", "0");
    expect(screen.getByText("El desarrollo todavía no tiene tareas.")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Listo" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "4" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
  });

  it("shows analysis, development and qa together", async () => {
    const active = {
      ...report,
      overallPercent: 75,
      areas: [
        { id: "ANALYSIS", label: "Análisis", weightPercent: 25, percent: 100 },
        { id: "DEVELOPMENT", label: "Desarrollo", weightPercent: 50, percent: 50 },
        { id: "QA", label: "QA", weightPercent: 25, percent: 100 },
      ],
    };
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("MEMBER"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/report") {
        return json(active);
      }
      if (url === "/api/projects/p1/scans") {
        return json(scans);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("Análisis (peso 25 %)")).toBeInTheDocument();
    expect(screen.getByText("Desarrollo (peso 50 %)")).toBeInTheDocument();
    expect(screen.getByText("QA (peso 25 %)")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Análisis" })).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("progressbar", { name: "Desarrollo" })).toHaveAttribute("aria-valuenow", "50");
    expect(screen.getByRole("progressbar", { name: "QA" })).toHaveAttribute("aria-valuenow", "100");
    expect(screen.getByRole("progressbar", { name: "Avance general" })).toHaveAttribute("aria-valuenow", "75");
  });

  it("asks for confirmation before deleting a project", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("ADMIN"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/report") {
        return json(report);
      }
      if (url === "/api/projects/p1/scans") {
        return json(scans);
      }
      if (url === "/api/projects/p1") {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected ${url}`);
    }));
    const user = userEvent.setup();

    renderApp();

    await user.click(await screen.findByRole("button", { name: "Eliminar" }));
    expect(screen.getByText("¿Quitar proyecto del orquestador? También se borran los escaneos, el historial del chat y la auditoría de calidad.")).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some((call) => call[1]?.method === "DELETE")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Sí, quitar" }));

    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some((call) => call[0] === "/api/projects/p1" && call[1]?.method === "DELETE")).toBe(true);
    });
  });

  it("downloads the markdown report", async () => {
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("MEMBER"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/report") {
        return json(report);
      }
      if (url === "/api/projects/p1/scans") {
        return json(scans);
      }
      if (url === "/api/projects/p1/report/markdown") {
        return new Response("# Informe", {
          status: 200,
          headers: { "Content-Type": "text/markdown", "Content-Disposition": "attachment; filename=\"informe-acme-widget.md\"" },
        });
      }
      throw new Error(`Unexpected ${url}`);
    }));
    const user = userEvent.setup();

    renderApp();
    await user.click(await screen.findByRole("button", { name: "Descargar texto" }));

    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some((call) => call[0] === "/api/projects/p1/report/markdown")).toBe(true);
    });
  });
});
