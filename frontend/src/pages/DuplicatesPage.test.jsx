/**
 * Renders the duplicates view from the measured report.
 * An empty block list stays at zero percent and zero lines.
 * A repeated block shows its percent, its lines, and both paths.
 */
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DuplicatesPage } from "./DuplicatesPage.jsx";

const project = { id: "p1", owner: "acme", name: "widget", branch: "main" };

function json(body) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DuplicatesPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DuplicatesPage", () => {
  it("shows zero when the report has no repeated blocks", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/quality/duplicates") {
        return json({
          pending: false,
          percent: 0,
          totalLines: 10,
          duplicatedLines: 0,
          affectedFiles: [],
          blockCount: 0,
          blocks: [],
        });
      }
      throw new Error(`Unexpected ${url}`);
    }));
    renderPage();
    expect(await screen.findByText("0 %")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Duplicados" })).toBeInTheDocument();
    expect(screen.getByText("0 de 10 líneas, 0 bloques.")).toBeInTheDocument();
    expect(screen.getByText("Archivos afectados: ninguno.")).toBeInTheDocument();
  });

  it("lists a repeated block with its percent and lines", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url === "/api/projects") {
        return json([project]);
      }
      if (url === "/api/projects/p1/quality/duplicates") {
        return json({
          pending: false,
          percent: 12.5,
          totalLines: 96,
          duplicatedLines: 12,
          affectedFiles: ["src/a.js", "src/b.js"],
          blockCount: 1,
          blocks: [{
            lines: 6,
            occurrences: [
              { path: "src/a.js", start: 1, end: 6 },
              { path: "src/b.js", start: 10, end: 15 },
            ],
          }],
        });
      }
      throw new Error(`Unexpected ${url}`);
    }));
    renderPage();
    expect(await screen.findByText("12.5 %")).toBeInTheDocument();
    expect(screen.getByText("12 de 96 líneas, 1 bloques.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "6 líneas" })).toBeInTheDocument();
    expect(screen.getByText("src/a.js:1-6")).toBeInTheDocument();
    expect(screen.getByText("src/b.js:10-15")).toBeInTheDocument();
  });
});
