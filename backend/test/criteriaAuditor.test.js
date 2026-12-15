/**
 * Locks the executive verdict, the H and C rows, and the PDF section labels.
 * Counts come from the fixture. A missing README does not invent criteria.
 * The PDF text is uncompressed so the section titles stay readable.
 */
import { describe, expect, it } from "vitest";

function pdfWords(raw) {
  return [...raw.matchAll(/<([0-9A-Fa-f]+)>/g)].map((match) => Buffer.from(match[1], "hex").toString("latin1")).join("");
}
import { auditCriteria } from "../src/reports/criteriaAuditor.js";
import { writePdf } from "../src/reports/pdf.js";

const project = { owner: "acme", name: "widget", branch: "main" };

describe("criteria auditor", () => {
  it("passes when every README criterion holds and quality is clean", () => {
    const result = auditCriteria({
      project,
      scan: { paths: ["README.md"] },
      audit: { findings: [] },
      readme: { path: "README.md", text: "# Listo\n- El informe vive en README.md\n" },
    });
    expect(result.verdict).toBe("APROBADO/PASS");
    expect(result.metrics).toEqual({ evaluated: 2, passed: 2, failed: 0 });
    expect(result.criteriaTable[1]).toMatchObject({ id: "C2", criterion: "El informe vive en README.md", status: "cumple" });
    expect(result.findings).toEqual([]);
  });

  it("fails a missing CI file and records the quality finding as H1", () => {
    const result = auditCriteria({
      project,
      scan: { paths: ["README.md", "src/App.js"] },
      audit: {
        findings: [{
          path: "src/App.js",
          severity: "MEDIUM",
          kind: "MISSING_TEST",
          detail: "No hay una prueba automatizada correspondiente. Línea 3.",
        }],
      },
      readme: { path: "README.md", text: "# Requisitos\n- El informe vive en README.md\n- La CI vive en .github/workflows/ci.yml\n" },
    });
    expect(result.verdict).toBe("REPROBADO/FAIL");
    expect(result.criteriaTable.map((row) => row.status)).toEqual(["cumple", "cumple", "no cumple"]);
    expect(result.criteriaTable[2].id).toBe("C3");
    expect(result.findings[0]).toMatchObject({
      id: "H1",
      severity: "MEDIUM",
      location: "src/App.js:3",
      solution: "Añadir la pareja de prueba del archivo.",
    });
    expect(result.metrics).toEqual({ evaluated: 4, passed: 2, failed: 2 });
    expect(result.qaStatus.missing).toEqual(["src/App.js"]);
    expect(result.qaStatus.existing).toEqual([]);
    expect(result.motivo).toContain("2 comprobación(es)");
  });

  it("does not invent criteria when the README is missing", () => {
    const result = auditCriteria({ project, scan: { paths: [] }, audit: null, readme: null });
    expect(result.verdict).toBe("APROBADO/PASS");
    expect(result.criteriaTable).toEqual([]);
    expect(result.metrics.failed).toBe(0);
    expect(result.motivo).toContain("no hay README.md");
  });
});

describe("executive pdf", () => {
  it("prints the corporate sections and the stored verdict", async () => {
    const executive = auditCriteria({
      project,
      scan: { paths: ["README.md"] },
      audit: { findings: [] },
      readme: { path: "README.md", text: "- El informe vive en README.md\n" },
    });
    const pdf = await writePdf({
      report: project,
      executive,
      sessionId: "ses_test",
      generatedAt: new Date("2026-12-15T15:00:00Z"),
    });
    const raw = pdf.toString("latin1");
    const text = pdfWords(raw);
    expect(raw.startsWith("%PDF")).toBe(true);
    expect(raw).toContain("0 0.2 0.4 scn");
    expect(raw).toContain("0.4470588235294118 0.807843137254902 scn");
    expect(text).toContain("Informe ejecutivo de hallazgos y soluciones");
    expect(text).toContain("acme/widget");
    expect(text).toContain("ses_test");
    expect(text).toContain("APROBADO/PASS");
    expect(text).toContain("Resumen de fallos detectados");
    expect(text).toContain("Estado de pruebas automatizadas");
    expect(text).toContain("Tabla resumen de requisitos evaluados");
    expect(text).toContain("Observaciones y mejoras opcionales");
  });
});
