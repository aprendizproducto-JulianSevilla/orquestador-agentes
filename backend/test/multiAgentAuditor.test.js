import { describe, expect, it } from "vitest";
import { buildAgentReport } from "../src/chat/multiAgentAuditor.js";

describe("multi-agent auditor", () => {
  it("writes four roles from the README lines and the stored findings", () => {
    const report = buildAgentReport({
      project: { owner: "acme", name: "widget", branch: "main" },
      scan: { filesRead: 2, filesSkipped: 0, paths: ["README.md", "src/App.js"], status: "COMPLETED" },
      audit: {
        score: 84,
        findings: [{
          path: "src/App.js",
          severity: "MEDIUM",
          kind: "MISSING_TEST",
          detail: "No hay una prueba automatizada correspondiente. Línea 3.",
        }],
      },
      readme: { path: "README.md", text: "# Requisitos\n- El informe vive en README.md\n" },
    });
    expect(report.map((part) => part.agent)).toEqual(["COORDINATOR", "ANALYST", "DEVELOPER", "QA"]);
    expect(report[0].content).toContain("2 de 2 archivos leídos");
    expect(report[1].content).toContain("C1 (README.md:1)");
    expect(report[1].content).toContain("C2 (README.md:2)");
    expect(report[1].content).toContain("F1: src/App.js:3");
    expect(report[1].content).toContain("| Ruta | Interfaz |");
    expect(report[2].content).toContain("Falta la pareja de prueba de App.js");
    expect(report[2].content).toContain("No escribo en main.");
    expect(report[3].content).toContain("84 de 100, letra B");
    expect(report[3].content).toContain("No aprobado");
    expect(report[3].citations).toEqual([{ path: "src/App.js", line: 3 }]);
  });

  it("does not invent a score when the audit is missing", () => {
    const report = buildAgentReport({
      project: { owner: "local", name: "demo", branch: "local" },
      scan: { filesRead: 0, filesSkipped: 0, paths: [], status: "COMPLETED" },
      audit: null,
      readme: null,
    });
    expect(report[3].content).toContain("no hay nota");
    expect(report[3].content).not.toMatch(/\d+ de 100/);
  });
});
