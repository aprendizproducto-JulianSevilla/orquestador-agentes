/**
 * The executive Markdown keeps the reference sections and the Certicámara PDF header.
 * Counts and the verdict come from the coordinator dictamen, not from a guessed score.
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
  "Dónde: `src/App.js:3`",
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
    const pdf = new TextDecoder("latin1").decode(construirPdf(report.markdown));
    expect(pdf.startsWith("%PDF")).toBe(true);
    expect(pdf).toContain("0.000 0.200 0.400 rg");
    expect(pdf).toContain("0.000 0.447 0.808 rg");
    expect(pdf).toContain("REPROBADO/FAIL");
  });
});
