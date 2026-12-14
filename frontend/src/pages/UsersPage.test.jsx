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
      <MemoryRouter initialEntries={["/usuarios"]}>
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
  document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("UsersPage", () => {
  it("invites a person and lists who already has access", async () => {
    const people = [
      { id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN", status: "ACTIVE", self: true },
    ];
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "ADMIN" });
      }
      if (url === "/api/auth/csrf") {
        document.cookie = "XSRF-TOKEN=test-token";
        return json({ headerName: "X-XSRF-TOKEN" });
      }
      if (url === "/api/users" && (!options.method || options.method === "GET")) {
        return json(people);
      }
      if (url === "/api/users" && options.method === "POST") {
        const body = JSON.parse(options.body);
        expect(body).toMatchObject({ email: "bea@example.com", role: "MEMBER", password: "password-ok-12" });
        people.push({
          id: "u2",
          email: body.email,
          displayName: "bea",
          role: "MEMBER",
          status: "ACTIVE",
          self: false,
        });
        return json(people[1], 201);
      }
      throw new Error(`Unexpected ${options.method || "GET"} ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Invitar usuario" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Qué puede hacer cada rol" })).toBeInTheDocument();
    expect(await screen.findByText("Activa (tú)")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar" })).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Correo electrónico"), "bea@example.com");
    await userEvent.selectOptions(screen.getByLabelText("Rol"), "MEMBER");
    await userEvent.type(screen.getByLabelText("Contraseña inicial"), "password-ok-12");
    await userEvent.click(screen.getByRole("button", { name: "Enviar invitación" }));

    expect(await screen.findByText("Activo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Quitar" })).toBeInTheDocument();
  });

  it("shows the server message when a reader opens the page", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ id: "u1", email: "ada@example.com", displayName: "Ada", role: "READONLY" });
      }
      if (url === "/api/users") {
        return json({ detail: "No tienes permiso para esta acción." }, 403);
      }
      throw new Error(`Unexpected ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("alert")).toHaveTextContent("No tienes permiso para esta acción.");
    expect(screen.getByRole("button", { name: "Enviar invitación" })).toBeDisabled();
  });
});
