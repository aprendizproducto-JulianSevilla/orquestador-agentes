import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/registros"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function json(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("LogsPage", () => {
  it("lists an audit event and the minutes of each agent", async () => {
    const at = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (String(url).startsWith("/api/audit")) {
        return json({
          events: [{ id: "e1", at, agent: "ANALISTA", level: "ERROR", label: "Escaneo fallido", detail: "clone_failed" }],
          timeByAgent: { ANALISTA: 2, DESARROLLADOR: 1, QA: 0 },
        });
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();
    expect(await screen.findByRole("heading", { name: "Registros y métricas" })).toBeInTheDocument();
    expect(await screen.findByText(/Escaneo fallido/)).toBeInTheDocument();
    expect(screen.getByText("2 min")).toBeInTheDocument();
    expect(screen.getByLabelText("Buscar en los registros")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Error" }));
    expect(screen.getByRole("button", { name: "Error" })).toHaveClass("btn-charcoal");
  });
});
