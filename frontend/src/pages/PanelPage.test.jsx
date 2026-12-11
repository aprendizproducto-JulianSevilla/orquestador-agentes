import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";

function renderApp() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("PanelPage", () => {
  it("shows an empty state when no project is connected", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/projects") {
        return json([]);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Proyecto activo" })).toBeInTheDocument();
    expect(await screen.findByText("Todavía no hay proyectos conectados.")).toBeInTheDocument();
  });

  it("shows the newest project", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "MEMBER" });
      }
      if (url === "/api/projects") {
        return json([{
          id: "p1",
          owner: "acme",
          name: "widget",
          repositoryUrl: "https://github.com/acme/widget",
          branch: "main",
          tokenConfigured: false,
          createdAt: "2026-12-01T00:00:00Z",
        }]);
      }
      if (url === "/api/projects/p1/scans/latest") {
        return json({ detail: "No encontramos ese escaneo." }, 404);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByText("acme/widget")).toBeInTheDocument();
    expect(screen.getByText("Rama main")).toBeInTheDocument();
    expect(await screen.findByText("Todavía no se ha escaneado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver proyectos" })).toHaveAttribute("href", "/proyectos");
  });
});
