import { render, screen } from "@testing-library/react";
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

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/chat"]}>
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

describe("ChatPage", () => {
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

    expect(await screen.findByRole("heading", { name: "Chat" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "Repositorio de GitHub" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Carpeta local" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Conecta un proyecto para empezar")).toBeDisabled();
  });

  it("lets a read-only person see a citation without writing", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("READONLY"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/scans/latest") {
        return json({ id: "s1", status: "COMPLETED", percent: 100, paths: ["src/App.java"] });
      }
      if (url === "/api/projects/p1/chat") {
        return json([{
          id: "m1",
          role: "ASSISTANT",
          agent: "ANALYST",
          content: "Como analista, revisaría src/App.java:1.",
          citations: [{ path: "src/App.java", line: 1 }],
          createdAt: "2026-12-01T00:00:01Z",
        }]);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("src/App.java:1")).toBeInTheDocument();
    expect(await screen.findByText("Listo")).toBeInTheDocument();
    expect(screen.queryByLabelText("Mensaje")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Analista" })).toBeDisabled();
  });

  it("shows the scan as in progress and keeps the composer closed", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json(session("ADMIN"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/scans/latest") {
        return json({ id: "s1", status: "RUNNING", percent: 40, paths: [] });
      }
      if (url === "/api/projects/p1/chat") {
        return json([]);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("Revisando acme/widget")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
  });

  it("sends a question once the scan is ready and shows the cited file", async () => {
    const history = [];
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json(session("ADMIN"));
      }
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/scans/latest") {
        return json({ id: "s1", status: "COMPLETED", percent: 100, paths: ["src/App.java"] });
      }
      if (url === "/api/projects/p1/chat" && options.method === "POST") {
        history.push({
          id: "a1",
          role: "ASSISTANT",
          agent: "ANALYST",
          content: "Como analista, revisaría src/App.java:1.",
          citations: [{ path: "src/App.java", line: 1 }],
          createdAt: "2026-12-01T00:00:01Z",
        });
        return json(history[0], 201);
      }
      if (url === "/api/projects/p1/chat") {
        return json(history);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();
    const user = userEvent.setup();

    expect(await screen.findByText("Listo")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Pregunta sobre el código"), "¿Qué hace App?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("src/App.java:1")).toBeInTheDocument();
  });
});
