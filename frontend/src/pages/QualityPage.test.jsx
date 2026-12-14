import { render, screen } from "@testing-library/react";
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

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/calidad"]}>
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

describe("QualityPage", () => {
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

    expect(await screen.findByRole("heading", { name: "Calidad del código" })).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay proyectos conectados.")).toBeInTheDocument();
  });

  it("shows findings grouped by severity and the file path", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("READONLY"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/scans/latest") {
        return json({ detail: "No encontramos ese escaneo.", code: "scan_not_found" }, 404);
      }
      if (url === "/api/projects/p1/quality") {
        return json({
          id: "q1",
          projectId: "p1",
          scanId: "s1",
          score: 74,
          highCount: 1,
          mediumCount: 1,
          lowCount: 1,
          findings: [
            { path: "secrets.yml", severity: "HIGH", kind: "EXPOSED_CONFIG", detail: "El nombre parece configuración expuesta." },
            { path: "src/App.java", severity: "MEDIUM", kind: "MISSING_TEST", detail: "No hay una prueba automatizada correspondiente." },
            { path: "src/App.java", severity: "LOW", kind: "TODOS", detail: "Contiene 1 líneas con TODO o FIXME." },
          ],
          createdAt: "2026-01-01T00:00:00Z",
        });
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("74 de 100")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Alta" })).toBeInTheDocument();
    expect(screen.getByText("secrets.yml")).toBeInTheDocument();
    expect(screen.getAllByText("src/App.java")).toHaveLength(2);
    expect(screen.getByText("No hay una prueba automatizada correspondiente.")).toBeInTheDocument();
  });

  it("explains when the project has no quality audit yet", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("MEMBER"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/quality") {
        return json({ code: "quality_not_found", detail: "Todavía no hay una auditoría de calidad." }, 404);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("Todavía no hay una auditoría de calidad.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Alta" })).not.toBeInTheDocument();
  });
});
