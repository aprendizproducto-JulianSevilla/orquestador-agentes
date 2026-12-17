/**
 * Locks the executive verdict, the H and C rows, and the PDF section labels.
 * Section titles are not criteria. Node 22 follows the engine or the workflow.
 * Counts come from the fixture. A missing README does not invent criteria.
 * The PDF text is uncompressed so the section titles stay readable.
 * An engine below 22 leaves that criterion unmet.
 * A stored row is kept only when the current scope still accepts it.
 * Lockfiles, tests, and source modules named like secrets stay out of H1..Hn.
 * Node 22 is read from the backend, the frontend, and the CI workflow.
 */
import { describe, expect, it } from "vitest";

function pdfWords(raw) {
  return [...raw.matchAll(/<([0-9A-Fa-f]+)>/g)].map((match) => Buffer.from(match[1], "hex").toString("latin1")).join("");
}
import { noteNodeFile, node22Ok } from "../src/quality/auditScope.js";
import { auditCriteria } from "../src/reports/criteriaAuditor.js";
import { dictamenMarkdown } from "../src/reports/dictamen.js";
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
    expect(result.metrics).toEqual({ evaluated: 1, passed: 1, failed: 0 });
    expect(result.criteriaTable[0]).toMatchObject({ id: "C1", criterion: "El informe vive en README.md", status: "cumple" });
    expect(result.findings).toEqual([]);
  });

  it("fails a missing CI file and records the quality finding as H1", () => {
    const result = auditCriteria({
      project,
      scan: { paths: ["README.md", "src/App.js"] },
      audit: {
        findings: [{
          path: "src/userService.js",
          severity: "MEDIUM",
          kind: "MISSING_TEST",
          detail: "No hay una prueba automatizada correspondiente. Línea 3.",
        }],
      },
      readme: { path: "README.md", text: "# Requisitos\n- El informe vive en README.md\n- La CI vive en .github/workflows/ci.yml\n" },
    });
    expect(result.verdict).toBe("REPROBADO/FAIL");
    expect(result.criteriaTable.map((row) => row.status)).toEqual(["cumple", "no cumple"]);
    expect(result.criteriaTable[1].id).toBe("C2");
    expect(result.findings[0]).toMatchObject({
      id: "H1",
      severity: "MEDIUM",
      location: "src/userService.js:3",
      solution: "Añadir la pareja de prueba del archivo.",
    });
    expect(result.metrics).toEqual({ evaluated: 3, passed: 1, failed: 2 });
    expect(result.qaStatus.missing).toEqual([]);
    expect(result.qaStatus.existing).toEqual([]);
    expect(result.motivo).toContain("2 comprobación(es)");
  });

  it("lists failed criteria in the dictamen when there are no static findings", () => {
    const paths = ["README.md"];
    const executive = auditCriteria({
      project,
      scan: { paths },
      audit: { findings: [] },
      readme: {
        path: "README.md",
        text: "# Requisitos\n- El informe vive en README.md\n- La CI vive en .github/workflows/ci.yml\n",
      },
    });
    expect(executive.findings).toEqual([]);
    expect(executive.criteriaTable[1]).toMatchObject({ id: "C2", status: "no cumple" });
    const text = dictamenMarkdown({ project, executive, duplicates: null, paths });
    expect(text).toContain("#### C2.");
    expect(text).toContain("Criterio incumplido");
    expect(text).not.toMatch(/### Fallos\nNinguno\./);
  });

  it("does not invent criteria when the README is missing", () => {
    const result = auditCriteria({ project, scan: { paths: [] }, audit: null, readme: null });
    expect(result.verdict).toBe("APROBADO/PASS");
    expect(result.criteriaTable).toEqual([]);
    expect(result.metrics.failed).toBe(0);
    expect(result.motivo).toBe("Todos los criterios y reglas de calidad evaluados cumplen.");
  });

  it("drops section titles and marks Node 22 from the engine", () => {
    const text = [
      "# Orquestador de agentes",
      "## Requisitos",
      "- Node.js 22 o superior",
      "## Arranque",
      "- Backend, en el puerto 8080:",
    ].join("\n");
    const ready = auditCriteria({
      project,
      scan: { paths: ["package.json", ".github/workflows/ci.yml", "README.md"] },
      audit: { findings: [] },
      readme: { path: "README.md", text },
      nodeEvidence: { engines: ">=22.0.0", workflow: "22" },
    });
    expect(ready.criteriaTable.map((row) => row.criterion)).toEqual(["Node.js 22 o superior"]);
    expect(ready.criteriaTable[0]).toMatchObject({ id: "C1", status: "cumple" });
    const older = auditCriteria({
      project,
      scan: { paths: ["package.json"] },
      audit: { findings: [] },
      readme: { path: "README.md", text: "- Node.js 22 o superior\n" },
      nodeEvidence: { engines: ">=18" },
    });
    expect(older.criteriaTable[0].status).toBe("no cumple");
  });

  it("drops stored findings that the current scope rejects", () => {
    const paths = [
      "src/auth/passwords.js",
      "package-lock.json",
      "src/App.test.js",
      "README.md",
      "backend/src/users/routes.js",
      "backend/src/users/userService.js",
      "backend/test/api.test.js",
      "credentials.json",
    ];
    const result = auditCriteria({
      project,
      scan: { paths },
      audit: {
        findings: [
          { path: "src/auth/passwords.js", severity: "HIGH", kind: "EXPOSED_CONFIG", detail: "nombre" },
          { path: "package-lock.json", severity: "MEDIUM", kind: "LARGE_FILE", detail: "grande" },
          { path: "src/App.test.js", severity: "LOW", kind: "LOW_COMMENTS", detail: "pocos" },
          { path: "README.md", severity: "LOW", kind: "TODOS", detail: "pendiente" },
          { path: "backend/src/users/routes.js", severity: "MEDIUM", kind: "MISSING_TEST", detail: "falta" },
          { path: "backend/src/users/userService.js", severity: "MEDIUM", kind: "MISSING_TEST", detail: "falta" },
          { path: "credentials.json", severity: "HIGH", kind: "EXPOSED_CONFIG", detail: "nombre" },
        ],
      },
      readme: { path: "README.md", text: "# Configuración\n- Node.js 22 o superior\n" },
      nodeEvidence: { engines: ">=22" },
    });
    expect(result.findings.map((item) => item.path)).toEqual(["backend/src/users/userService.js", "credentials.json"]);
    expect(result.criteriaTable.map((row) => row.criterion)).toEqual(["Node.js 22 o superior"]);
    expect(result.criteriaTable[0].status).toBe("cumple");
    const text = dictamenMarkdown({ project, executive: result, duplicates: null, paths });
    expect(text).not.toContain("passwords.js");
    expect(text).not.toContain("package-lock.json");
    expect(text).toContain("userService.js");
    expect(text).toContain("credentials.json");
    expect(text).toContain("2 comprobación(es) no cumplen");
    expect(text).not.toContain("routes.js");
  });

  it("reads Node 22 from the app manifests and ignores a lockfile", () => {
    const evidence = {};
    noteNodeFile("package-lock.json", JSON.stringify({ engines: { node: ">=18" } }), evidence);
    expect(evidence.engines).toBeUndefined();
    noteNodeFile("backend/package.json", JSON.stringify({ engines: { node: ">=22.0.0" } }), evidence);
    noteNodeFile("frontend/package.json", JSON.stringify({ engines: { node: ">=22.0.0" } }), evidence);
    noteNodeFile(".github/workflows/ci.yml", "node-version: \"22\"\n", evidence);
    noteNodeFile(".nvmrc", "22\n", evidence);
    noteNodeFile(".node-version", "22\n", evidence);
    expect(node22Ok(evidence)).toBe(true);
    const onlyNvm = {};
    noteNodeFile(".nvmrc", "v22.12.0\n", onlyNvm);
    expect(node22Ok(onlyNvm)).toBe(true);
    const onlyPin = {};
    noteNodeFile(".node-version", "22\n", onlyPin);
    expect(node22Ok(onlyPin)).toBe(true);
    const ready = auditCriteria({
      project,
      scan: { paths: [".nvmrc", "README.md"] },
      audit: { findings: [] },
      readme: { path: "README.md", text: "- Node.js 22 o superior\n" },
      nodeEvidence: onlyNvm,
    });
    expect(ready.criteriaTable[0]).toMatchObject({ criterion: "Node.js 22 o superior", status: "cumple" });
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
