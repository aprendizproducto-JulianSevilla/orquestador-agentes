/**
 * The executive Markdown keeps the reference sections and the Certicámara PDF header.
 * Counts and the verdict come from the coordinator dictamen, not from a guessed score.
 * An old dictamen drops lockfiles, tests, and source modules that are not secrets.
 * Section titles from the README stay out of the requirements table.
 */
import { describe, expect, it } from "vitest";
import { construirReporte } from "./informeEjecutivo.js";
import { construirPdf } from "./pdfInforme.js";

const dictamen = [
  "## Informe ejecutivo",
  "Proyecto: acme/widget",
  "Veredicto: fail",
  "Motivo: Falta la prueba de App.js.",
  "Criterios: 1 evaluados, 0 cumplen, 1 fallan.",
  "### Fallos",
  "#### H1. Falta la prueba | Media",
  "Qué: No hay pareja de prueba.",
  "Dónde: `src/userService.js:3`",
  "Impacto: Riesgo medio para la revisión.",
  "Solución: Añadir la pareja de prueba del archivo.",
  "### Pruebas",
  "Existen: ninguno",
  "Faltan: src/App.js",
  "### Requisitos",
  "| ID | Descripción | Estado |",
  "| --- | --- | --- |",
  "| C1 | El informe vive en README.md | incumple |",
  "### Observaciones",
  "- Duplicación medida: 3.75 % (107 de 2857 líneas, 5 bloques).",
].join("\n");

describe("executive report", () => {
  it("builds the five sections and a navy PDF", () => {
    const report = construirReporte({
      messages: [{ role: "ASSISTANT", agent: "COORDINATOR", content: dictamen }],
      sessionId: "ses_test",
      now: new Date("2026-12-15T20:00:00Z"),
    });
    expect(report.markdown).toContain("**Sesión:** ses_test");
    expect(report.markdown).toContain("**Veredicto final:** REPROBADO/FAIL");
    expect(report.markdown).toContain("## Resumen de fallos detectados");
    expect(report.markdown).toContain("¿Qué está fallando?");
    expect(report.markdown).toContain("## Estado de pruebas automatizadas (QA)");
    expect(report.markdown).toContain("| C1 | El informe vive en README.md | Incumple |");
    expect(report.markdown).toContain("## Observaciones y mejoras opcionales");
    expect(report.markdown).toContain("3.75 %");
    expect(report.markdown).toContain("src/userService.js:3");
    const pdf = new TextDecoder("latin1").decode(construirPdf(report.markdown));
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf).toContain("0.000 0.200 0.400 rg");
    expect(pdf).toContain("0.000 0.447 0.808 rg");
    expect(pdf).toContain("REPROBADO/FAIL");
  });

  it("shows criterion failures when static findings are empty", () => {
    const soloCriterio = [
      "## Informe ejecutivo",
      "Proyecto: gorilla/mux",
      "Veredicto: fail",
      "Motivo: 1 comprobación(es) no cumplen",
      "Criterios: 2 evaluados, 1 cumplen, 1 fallan.",
      "### Fallos",
      "Ninguno.",
      "### Pruebas",
      "Existen: ninguno",
      "Faltan: ninguno",
      "### Requisitos",
      "| ID | Descripción | Estado |",
      "| --- | --- | --- |",
      "| C1 | El informe vive en README.md | cumple |",
      "| C11 | [Serving Single Page Applications](#serving-single-page-applications) | incumple |",
      "### Observaciones",
      "- Sin bloques.",
    ].join("\n");
    const report = construirReporte({
      messages: [{ role: "ASSISTANT", agent: "COORDINATOR", content: soloCriterio }],
      sessionId: "ses_mux",
    });
    expect(report.markdown).not.toContain("No se encontraron fallos.");
    expect(report.markdown).toContain("### C11.");
    expect(report.markdown).toContain("Serving Single Page Applications");
  });

  it("drops lockfiles, source secrets, tests, and route gaps from an old dictamen", () => {
    const noisy = [
      "## Informe ejecutivo",
      "Proyecto: acme/widget",
      "Veredicto: fail",
      "Motivo: Hallazgos viejos.",
      "Criterios: 5 evaluados, 0 cumplen, 5 fallan.",
      "### Fallos",
      "#### H1. Falta la prueba | Media",
      "Qué: No hay pareja de prueba.",
      "Dónde: `src/userService.js:3`",
      "Impacto: Riesgo medio para la revisión.",
      "Solución: Añadir la pareja de prueba del archivo.",
      "#### H2. Configuración expuesta | Alta",
      "Qué: nombre",
      "Dónde: `src/auth/passwords.js:1`",
      "Impacto: Riesgo alto para la revisión.",
      "Solución: Quitar el archivo sensible del repositorio.",
      "#### H3. Archivo demasiado grande | Media",
      "Qué: grande",
      "Dónde: `package-lock.json:1`",
      "Impacto: Riesgo medio para la revisión.",
      "Solución: Dividir el archivo.",
      "#### H4. Pocos comentarios | Baja",
      "Qué: pocos",
      "Dónde: `src/App.test.js:1`",
      "Impacto: Riesgo bajo para la revisión.",
      "Solución: Documentar el archivo.",
      "#### H5. Falta la prueba | Media",
      "Qué: falta",
      "Dónde: `backend/src/users/routes.js:1`",
      "Impacto: Riesgo medio para la revisión.",
      "Solución: Añadir la pareja de prueba del archivo.",
      "### Pruebas",
      "Existen: ninguno",
      "Faltan: package-lock.json, backend/src/users/routes.js, src/userService.js",
      "### Requisitos",
      "| ID | Descripción | Estado |",
      "| --- | --- | --- |",
      "| C1 | Orquestador de agentes | cumple |",
      "| C2 | Node.js 22 o superior | cumple |",
      "### Observaciones",
      "- Sin bloques.",
    ].join("\n");
    const report = construirReporte({
      messages: [{ role: "ASSISTANT", agent: "COORDINATOR", content: noisy }],
      sessionId: "ses_test",
    });
    expect(report.markdown).toContain("src/userService.js:3");
    expect(report.markdown).not.toContain("passwords.js");
    expect(report.markdown).not.toContain("package-lock.json");
    expect(report.markdown).not.toContain("App.test.js");
    expect(report.markdown).not.toContain("routes.js");
    expect(report.markdown).not.toContain("Orquestador de agentes");
    expect(report.markdown).toContain("Node.js 22 o superior");
    expect(report.markdown).toContain("1 criterios evaluados, 0 cumplen, 1 fallan.");
    expect(report.markdown).toContain("1 comprobación(es) no cumplen");
    expect(report.markdown).toContain("**Qué falta:** src/userService.js");
  });
});
