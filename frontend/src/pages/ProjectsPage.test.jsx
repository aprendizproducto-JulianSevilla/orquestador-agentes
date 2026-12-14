import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthProvider.jsx";
import App from "../App.jsx";
import { ProjectsPage } from "./ProjectsPage.jsx";

function SignedIn({ children }) {
  const { user, loading } = useAuth();
  if (loading || !user) {
    return null;
  }
  return children;
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthProvider>
          <SignedIn>
            <ProjectsPage />
          </SignedIn>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function renderApp(path) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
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

const project = {
  id: "p1",
  owner: "acme",
  name: "widget",
  repositoryUrl: "https://github.com/acme/widget",
  branch: "main",
  tokenConfigured: true,
  createdAt: "2026-12-01T00:00:00Z",
};

function installFetch({ role = "ADMIN", projects = [], scan = null } = {}) {
  vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
    const method = options.method || "GET";
    if (url === "/api/auth/me") {
      return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role });
    }
    if (url === "/api/projects" && method === "GET") {
      return json(projects);
    }
    if (url === "/api/projects/p1/scans/latest") {
      return json({ detail: "No encontramos ese escaneo.", code: "scan_not_found" }, 404);
    }
    if (url === "/api/projects/p1/scans" && method === "POST") {
      return json(scan, 202);
    }
    if (url === "/api/projects/p1" && method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  }));
}

class MockEventSource {
  static instance = null;

  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.closed = false;
    MockEventSource.instance = this;
  }

  addEventListener(type, handler) {
    this.listeners[type] = handler;
  }

  close() {
    this.closed = true;
  }

  emit(type, data) {
    this.listeners[type]?.({ data: JSON.stringify(data) });
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  MockEventSource.instance = null;
});

describe("ProjectsPage", () => {
  it("sends /proyectos to the report", async () => {
    installFetch({ projects: [] });

    renderApp("/proyectos");

    expect(await screen.findByRole("heading", { name: "Informe" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Repositorio de GitHub" })).toBeInTheDocument();
  });

  it("shows an empty state when no repositories are connected", async () => {
    installFetch({ projects: [] });

    renderPage();

    expect(await screen.findByRole("heading", { name: "Proyectos" })).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay proyectos conectados.")).toBeInTheDocument();
    expect(screen.getByLabelText("URL del repositorio")).toBeInTheDocument();
  });

  it("hides connection actions from a read-only person", async () => {
    installFetch({ role: "READONLY", projects: [project] });

    renderPage();

    expect(await screen.findByRole("heading", { name: "acme/widget" })).toBeInTheDocument();
    expect(screen.queryByLabelText("URL del repositorio")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Escanear" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar" })).not.toBeInTheDocument();
  });

  it("asks for confirmation before deleting a project", async () => {
    installFetch({ projects: [project] });
    const user = userEvent.setup();

    renderPage();

    await user.click(await screen.findByRole("button", { name: "Eliminar" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/¿Eliminar acme\/widget/)).toBeInTheDocument();
    expect(vi.mocked(fetch).mock.calls.some((call) => call[1]?.method === "DELETE")).toBe(false);

    await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));

    await waitFor(() => {
      expect(vi.mocked(fetch).mock.calls.some((call) => call[0] === "/api/projects/p1" && call[1]?.method === "DELETE")).toBe(true);
    });
  });

  it("updates the progress bar from the live scan stream", async () => {
    vi.stubGlobal("EventSource", MockEventSource);
    installFetch({
      projects: [project],
      scan: {
        id: "s1",
        projectId: "p1",
        status: "RUNNING",
        percent: 0,
        filesRead: 0,
        filesSkipped: 0,
        paths: [],
        stage: "cloning",
        startedAt: "2026-12-01T00:00:00Z",
      },
    });
    const user = userEvent.setup();

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Escanear" }));
    await waitFor(() => expect(MockEventSource.instance).toBeTruthy());

    MockEventSource.instance.emit("progress", {
      scanId: "s1",
      status: "RUNNING",
      percent: 40,
      filesRead: 1,
      filesSkipped: 2,
      stage: "reading",
    });

    expect(await screen.findByText("40%")).toBeInTheDocument();
    expect(screen.getByText("Leyendo archivos")).toBeInTheDocument();

    MockEventSource.instance.emit("completed", {
      scanId: "s1",
      status: "COMPLETED",
      percent: 100,
      filesRead: 1,
      filesSkipped: 2,
      stage: "completed",
      paths: ["src/App.java"],
    });

    expect(await screen.findByText("src/App.java")).toBeInTheDocument();
  });
});
