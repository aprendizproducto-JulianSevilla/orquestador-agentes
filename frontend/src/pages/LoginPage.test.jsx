import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";

function renderApp(path = "/login") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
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
    headers: { "Content-Type": status === 401 ? "application/problem+json" : "application/json" },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  document.cookie = "XSRF-TOKEN=; Max-Age=0";
});

describe("LoginPage", () => {
  it("shows the invite-only form and keeps password recovery disabled", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/auth/me") {
        return json({ detail: "Inicia sesión para continuar.", code: "unauthenticated" }, 401);
      }
      if (url === "/api/auth/providers") {
        return json({ github: false });
      }
      throw new Error(`Unexpected request ${url}`);
    }));

    renderApp();

    expect(await screen.findByRole("heading", { name: "Orquestador" })).toBeInTheDocument();
    expect(screen.getByLabelText("Correo")).toBeInTheDocument();
    expect(screen.getByLabelText("Contraseña")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "¿Olvidaste tu contraseña?" })).toBeDisabled();
    expect(screen.getByText("Pide acceso a un administrador.")).toBeInTheDocument();
    expect(screen.getByText("Solo pueden entrar personas invitadas. Pide acceso a un administrador.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar con GitHub" })).toBeDisabled();
    expect(screen.getByText("GitHub no está configurado en este entorno.")).toBeInTheDocument();
  });

  it("shows the server message when the password is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url === "/api/auth/me") {
        return json({ detail: "Inicia sesión para continuar." }, 401);
      }
      if (url === "/api/auth/providers") {
        return json({ github: true });
      }
      if (url === "/api/auth/csrf") {
        document.cookie = "XSRF-TOKEN=test-token";
        return json({ headerName: "X-XSRF-TOKEN", parameterName: "_csrf" });
      }
      if (url === "/api/auth/login") {
        expect(options.headers["X-XSRF-TOKEN"]).toBe("test-token");
        expect(JSON.parse(options.body)).toMatchObject({
          email: "admin@example.com",
          password: "wrong-password",
        });
        return json(
          {
            title: "No se pudo iniciar sesión",
            status: 401,
            detail: "Correo o contraseña incorrectos, o la cuenta no está activa.",
            code: "authentication_failed",
          },
          401,
        );
      }
      throw new Error(`Unexpected request ${url}`);
    }));

    renderApp();
    await screen.findByLabelText("Correo");
    await userEvent.type(screen.getByLabelText("Correo"), "admin@example.com");
    await userEvent.type(screen.getByLabelText("Contraseña"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Correo o contraseña incorrectos, o la cuenta no está activa.",
    );
    expect(screen.getByRole("link", { name: "Continuar con GitHub" })).toHaveAttribute(
      "href",
      "/oauth2/authorization/github",
    );
  });
});
