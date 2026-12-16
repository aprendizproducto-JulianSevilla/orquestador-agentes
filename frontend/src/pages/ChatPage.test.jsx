/**
 * Covers the empty chat, a read-only citation, the live scan banner, and a follow-up question.
 * A finished scan shows the executive PDF action in the completed banner.
 * The composer stays available. Fetch is stubbed. No password is typed.
 * Limpiar chat asks for confirmation and then removes only the open session.
 * The session column lists, filters, opens, creates, and deletes threads.
 * The login session id stays visible when no chat thread is open.
 * Counts in the banner come from the scan payload and the thread text.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App.jsx";
import { stubChat } from "./chatPageHarness.js";

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/chat"]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ChatPage", () => {
  it("shows an empty state when no project is connected", async () => {
    stubChat({ projects: [], role: "ADMIN" });
    renderApp();
    expect(await screen.findByRole("heading", { name: "Chat" })).toBeInTheDocument();
    expect(await screen.findByText("ses_abc")).toBeInTheDocument();
    expect(screen.getByLabelText("Ruta local, URL de GitHub o una pregunta")).toBeEnabled();
    expect(screen.getByPlaceholderText("Ruta local, URL de GitHub o una pregunta")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "+ Nueva sesión" })).not.toBeInTheDocument();
  });

  it("lets a read-only person see a citation without writing", async () => {
    stubChat({
      role: "READONLY",
      scan: { id: "s1", status: "COMPLETED", percent: 100, paths: ["src/App.java"] },
      readerMessages: [{
        id: "m1",
        role: "ASSISTANT",
        agent: "ANALYST",
        content: "Como analista, revisaría src/App.java:1.",
        citations: [{ path: "src/App.java", line: 1 }],
        createdAt: "2026-12-01T00:00:01Z",
      }],
    });
    renderApp();
    expect(await screen.findByText("src/App.java:1")).toBeInTheDocument();
    const banners = await screen.findAllByText(/Listo — Escaneo completado/);
    expect(banners.length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Ruta local, URL de GitHub o una pregunta")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Limpiar chat" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "+ Nueva sesión" })).not.toBeInTheDocument();
  });

  it("shows a live banner while a scan is running and keeps the composer open", async () => {
    stubChat({ scan: { id: "s1", status: "RUNNING", percent: 40, paths: [] }, sessions: [] });
    renderApp();
    expect(await screen.findByText("Dev está auditando arquitectura, seguridad y duplicados...")).toBeInTheDocument();
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Avance del escaneo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Ruta local, URL de GitHub o una pregunta")).toBeEnabled();
  });

  it("sends a question once the scan is ready and shows the cited file", async () => {
    stubChat({
      sessions: [thread("ses_1", "Escaneo inicial - widget", "2026-12-02T00:00:00Z")],
      threads: { ses_1: [] },
      reply: {
        id: "a1",
        role: "ASSISTANT",
        agent: "ANALYST",
        content: "Como analista, revisaría src/App.java:1.",
        citations: [{ path: "src/App.java", line: 1 }],
        createdAt: "2026-12-01T00:00:01Z",
      },
    });
    renderApp();
    const user = userEvent.setup();
    const banners = await screen.findAllByText(/Listo — Escaneo completado/);
    expect(banners.length).toBeGreaterThan(0);
    await user.type(screen.getByLabelText("Ruta local, URL de GitHub o una pregunta"), "¿Qué hace App?");
    await user.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByText("src/App.java:1")).toBeInTheDocument();
  });

  it("offers the executive PDF when the scan is complete", async () => {
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
    stubChat({
      sessions: [thread("ses_1", "Escaneo inicial - widget", "2026-12-02T00:00:00Z")],
      threads: {
        ses_1: [
          { id: "u-source", role: "USER", agent: "COORDINATOR", content: "https://github.com/acme/widget", citations: [], createdAt: "2026-12-01T00:00:00Z" },
          { id: "qa-1", role: "ASSISTANT", agent: "QA", content: "Veredicto final: REPROBADO/FAIL.", citations: [], createdAt: "2026-12-01T00:00:04Z" },
        ],
      },
    });
    renderApp();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Descargar Informe Ejecutivo PDF" }));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it("asks before clearing the open session", async () => {
    stubChat({
      role: "MEMBER",
      sessions: [thread("ses_1", "Escaneo inicial - widget", "2026-12-02T00:00:00Z")],
      threads: {
        ses_1: [{ id: "m1", role: "USER", agent: "COORDINATOR", content: "Hola", citations: [], createdAt: "2026-12-01T00:00:00Z" }],
      },
    });
    renderApp();
    const user = userEvent.setup();
    expect(await screen.findByText("Hola")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar chat" }));
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.getByText("Hola")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar chat" }));
    await user.click(screen.getByRole("button", { name: "Confirmar" }));
    expect(await screen.findByText("Escribe una ruta, una URL o una pregunta.")).toBeInTheDocument();
    expect(screen.queryByText("Hola")).not.toBeInTheDocument();
  });

  it("lists, filters, switches, creates, and deletes sessions", async () => {
    const state = {
      scan: { id: "s1", status: "COMPLETED", percent: 100, filesRead: 4, paths: ["README.md"] },
      sessions: [
        thread("ses_a", "Revisión de seguridad", "2026-12-02T00:00:00Z"),
        thread("ses_b", "Escaneo inicial - widget", "2026-12-01T00:00:00Z"),
      ],
      threads: {
        ses_a: [{ id: "m-a", role: "USER", agent: "COORDINATOR", content: "Informe de seguridad\nCriterios: 2 evaluados.", citations: [], createdAt: "2026-12-02T00:00:00Z" }],
        ses_b: [{ id: "m-b", role: "USER", agent: "COORDINATOR", content: "Informe inicial", citations: [], createdAt: "2026-12-01T00:00:00Z" }],
      },
    };
    stubChat(state);
    renderApp();
    const user = userEvent.setup();
    expect(await screen.findByText("Chat — Revisión de seguridad")).toBeInTheDocument();
    expect(await screen.findByText(/Informe de seguridad/)).toBeInTheDocument();
    expect(screen.getAllByText("ses_a").length).toBeGreaterThan(0);
    expect(screen.getByText("2 sesiones guardadas")).toBeInTheDocument();
    expect(screen.getByText("Listo — Escaneo completado (4 archivos, 2 criterios evaluados)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Escaneo inicial - widget/ }));
    expect(await screen.findByText("Informe inicial")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Buscar sesión"), "inicial");
    expect(screen.queryByRole("button", { name: /^Revisión de seguridad/ })).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("Buscar sesión"));
    await user.click(screen.getByRole("button", { name: "+ Nueva sesión" }));
    expect(await screen.findByText("Chat — Nueva auditoría")).toBeInTheDocument();
    expect(screen.getByText("3 sesiones guardadas")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Eliminar Nueva auditoría" }));
    expect(await screen.findByText("2 sesiones guardadas")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Eliminar Nueva auditoría" })).not.toBeInTheDocument();
  });
});

function thread(id, title, updatedAt) {
  return { id, projectId: "p1", title, userId: "u1", createdAt: updatedAt, updatedAt };
}
