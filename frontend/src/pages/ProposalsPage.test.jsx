import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthProvider.jsx";
import App from "../App.jsx";
import { ProposalsPage } from "./ProposalsPage.jsx";

const project = {
  id: "p1",
  owner: "acme",
  name: "widget",
  repositoryUrl: "https://github.com/acme/widget",
  branch: "main",
  tokenConfigured: false,
  createdAt: "2026-12-01T00:00:00Z",
};

function proposal(overrides) {
  return {
    id: "prop-1",
    projectId: "p1",
    auditId: "audit-1",
    path: "src/Widget.js",
    severity: "MEDIUM",
    kind: "MISSING_TEST",
    title: "Añadir prueba para src/Widget.js",
    description: "No hay una prueba automatizada correspondiente.",
    patch: "diff --git a/src/Widget.test.js b/src/Widget.test.js\n+test(\"pending\", () => {});\n",
    status: "PENDING",
    workBranch: "fix/qa-abc123abc123",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function SignedIn({ children }) {
  const { user, loading } = useAuth();
  if (loading || !user) {
    return null;
  }
  return children;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <SignedIn>
            <ProposalsPage />
          </SignedIn>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/desarrollo"]}>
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

describe("ProposalsPage", () => {
  it("sends /desarrollo to the pipeline", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("ADMIN"));
      }
      if (url === "/api/projects") {
        return json([]);
      }
      if (url === "/api/tasks") {
        return json({ project: null, tasks: [] });
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Pipeline" })).toBeInTheDocument();
  });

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

    renderPage();

    expect(await screen.findByRole("heading", { name: "Desarrollo" })).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay proyectos conectados.")).toBeInTheDocument();
  });

  it("shows the suggested change and hides actions for a read-only user", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("READONLY"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/proposals") {
        return json([proposal({ severity: "HIGH", path: "secrets.yml", title: "Ignorar secrets.yml" })]);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderPage();

    expect(await screen.findByRole("heading", { name: "Ignorar secrets.yml" })).toBeInTheDocument();
    expect(screen.getByText("Alta")).toBeInTheDocument();
    expect(screen.getByText("secrets.yml")).toBeInTheDocument();
    expect(screen.getByText("Pendiente")).toBeInTheDocument();
    expect(screen.getByText("Rama fix/qa-abc123abc123")).toBeInTheDocument();
    expect(screen.getByLabelText("Cambio sugerido para secrets.yml")).toHaveTextContent("src/Widget.test.js");
    expect(screen.queryByRole("button", { name: "Generar propuestas" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechazar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aplicar en rama segura" })).not.toBeInTheDocument();
  });

  it("generates proposals from the latest quality audit", async () => {
    let proposals = [];
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      const method = options.method || "GET";
      if (url === "/api/auth/me") {
        return json(session("MEMBER"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/proposals" && method === "GET") {
        return json(proposals);
      }
      if (url === "/api/projects/p1/proposals/generate" && method === "POST") {
        proposals = [proposal()];
        return json(proposals, 201);
      }
      throw new Error(`Unexpected ${method} ${url}`);
    }));
    const user = userEvent.setup();

    renderPage();

    expect(await screen.findByText("Todavía no hay propuestas.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Generar propuestas" }));

    expect(await screen.findByRole("heading", { name: "Añadir prueba para src/Widget.js" })).toBeInTheDocument();
    expect(screen.getByText("Media")).toBeInTheDocument();
    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some((call) => (
        call[0] === "/api/projects/p1/proposals/generate" && call[1]?.method === "POST"
      ))).toBe(true);
    });
  });

  it("lets a member approve, reject and apply on a safe branch", async () => {
    const proposals = [
      proposal({ id: "prop-a", title: "Añadir prueba para src/Widget.js", path: "src/Widget.js" }),
      proposal({
        id: "prop-b",
        title: "Limpiar TODO en src/Notes.js",
        path: "src/Notes.js",
        kind: "TODOS",
        severity: "LOW",
        patch: "# src/Notes.js\n# Se eliminan las líneas que solo contienen TODO o FIXME.\n",
      }),
    ];
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      const method = options.method || "GET";
      if (url === "/api/auth/me") {
        return json(session("MEMBER"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/proposals" && method === "GET") {
        return json(proposals);
      }
      if (url === "/api/projects/p1/proposals/prop-a" && method === "PATCH") {
        return json(replace(proposals, "prop-a", JSON.parse(options.body).status));
      }
      if (url === "/api/projects/p1/proposals/prop-b" && method === "PATCH") {
        return json(replace(proposals, "prop-b", JSON.parse(options.body).status));
      }
      if (url === "/api/projects/p1/proposals/prop-a/apply" && method === "POST") {
        return json(replace(proposals, "prop-a", "APPLIED"));
      }
      throw new Error(`Unexpected ${method} ${url}`);
    }));
    const user = userEvent.setup();

    renderPage();

    const testCard = () => within(screen.getByRole("heading", { name: "Añadir prueba para src/Widget.js" }).closest(".card"));
    const todoCard = () => within(screen.getByRole("heading", { name: "Limpiar TODO en src/Notes.js" }).closest(".card"));

    expect(await screen.findByText("src/Widget.test.js", { exact: false })).toBeInTheDocument();
    await user.click(todoCard().getByRole("button", { name: "Rechazar" }));
    expect(await todoCard().findByText("Rechazada")).toBeInTheDocument();
    expect(todoCard().queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();

    await user.click(testCard().getByRole("button", { name: "Aprobar" }));
    await user.click(await testCard().findByRole("button", { name: "Aplicar en rama segura" }));
    expect(await testCard().findByText("Aplicada")).toBeInTheDocument();
    expect(testCard().getByText("Rama fix/qa-abc123abc123")).toBeInTheDocument();
  });
});

function replace(proposals, id, status) {
  const index = proposals.findIndex((item) => item.id === id);
  proposals[index] = { ...proposals[index], status };
  return proposals[index];
}
