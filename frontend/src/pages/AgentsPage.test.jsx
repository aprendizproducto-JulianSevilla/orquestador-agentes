import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthProvider.jsx";
import { AgentsPage } from "./AgentsPage.jsx";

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
            <AgentsPage />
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

const config = {
  project: { id: "p1", owner: "acme", name: "widget", branch: "main", tokenConfigured: false },
  excludedPatterns: [".git", ".env", "node_modules"],
  agents: [
    { role: "ANALISTA", model: "Modelo de razonamiento", instructions: "Lee el repositorio.", tools: ["Escanear repositorio"], accessLevel: "Solo lectura", maxIterations: 3 },
    { role: "DESARROLLADOR", model: "Modelo de código", instructions: "No escribe en main.", tools: ["Generar propuestas"], accessLevel: "Lectura y escritura (rama propia)", maxIterations: 3 },
    { role: "QA", model: "Modelo de revisión", instructions: "Revisa la auditoría.", tools: ["Auditar calidad"], accessLevel: "Solo lectura + ejecutar pruebas", maxIterations: 3 },
  ],
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("AgentsPage", () => {
  it("shows the three roles and saves the analyst instructions", async () => {
    document.cookie = "XSRF-TOKEN=test-token";
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/agents" && (!options.method || options.method === "GET")) {
        return json(config);
      }
      if (url === "/api/agents" && options.method === "PUT") {
        const body = JSON.parse(options.body);
        expect(body.agents[0].instructions).toContain("hallazgos altos");
        return json({
          ...config,
          agents: config.agents.map((item) => (
            item.role === "ANALISTA" ? { ...item, instructions: body.agents[0].instructions } : item
          )),
        });
      }
      throw new Error(`Unexpected ${options.method || "GET"} ${url}`);
    }));

    renderApp();
    expect(await screen.findByText("Escanear repositorio")).toBeInTheDocument();
    expect(screen.getByText("node_modules")).toBeInTheDocument();
    const instructions = screen.getAllByLabelText("Instrucciones del rol")[0];
    await userEvent.clear(instructions);
    await userEvent.type(instructions, "Resume los hallazgos altos.");
    await userEvent.click(screen.getAllByRole("button", { name: "Guardar cambios" })[0]);
    expect(await screen.findByDisplayValue("Resume los hallazgos altos.")).toBeInTheDocument();
  });
});
