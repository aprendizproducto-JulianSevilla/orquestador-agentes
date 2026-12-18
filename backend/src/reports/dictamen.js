/**
 * Escribe el dictamen único del coordinador a partir de criterios medidos, hallazgos y bloques duplicados.
 * Las palabras de estado siguen siendo cumple o incumple para que el informe ejecutivo pueda analizarlas.
 * Si falta el informe de duplicados, se indica. No se estima ningún porcentaje.
 * Cada hallazgo renderizado se vuelve a comprobar con el alcance de auditoría actual.
 */
import { findingApplies } from "../quality/auditScope.js";
import { executiveMetrics, listExecutiveFailures } from "./executiveFailures.js";

export function dictamenMarkdown({ project, executive, duplicates, paths = [] }) {
  const name = project ? `${project.owner}/${project.name}` : "el proyecto";
  const findings = (executive.findings || []).filter((item) => findingApplies(item, paths));
  const failureCards = listExecutiveFailures({ findings, criteriaTable: executive.criteriaTable });
  const missing = (executive.qaStatus?.missing || []).filter((filePath) => findingApplies({ path: filePath, kind: "MISSING_TEST" }, paths));
  const { evaluated, failed: failedCount } = executiveMetrics({ findings, criteriaTable: executive.criteriaTable });
  const passedCount = (executive.criteriaTable || []).filter((row) => row.status === "cumple").length;
  const motivo = failedCount > 0
    ? `${failedCount} comprobación(es) no cumplen`
    : "Todos los criterios y reglas de calidad evaluados cumplen.";
  const lines = [
    "## Informe ejecutivo",
    `Proyecto: ${name}`,
    `Veredicto: ${failedCount > 0 ? "fail" : "pass"}`,
    `Motivo: ${motivo}`,
    `Criterios: ${evaluated} evaluados, ${passedCount} cumplen, ${failedCount} fallan.`,
    "",
    "### Fallos",
  ];
  if (failureCards.length === 0) {
    lines.push("Ninguno.");
  }
  failureCards.forEach((item) => {
    lines.push(`#### ${item.id}. ${item.title} | ${severityLabel(item.severity)}`);
    lines.push(`Qué: ${item.whatFailed}`);
    lines.push(`Dónde: \`${item.location}\``);
    lines.push(`Impacto: ${item.impact}`);
    lines.push(`Solución: ${item.solution}`);
  });
  lines.push("", "### Pruebas", `Existen: ${list(executive.qaStatus?.existing)}`, `Faltan: ${list(missing)}`);
  lines.push("", "### Requisitos", "| ID | Descripción | Estado |", "| --- | --- | --- |");
  executive.criteriaTable.forEach((row) => {
    lines.push(`| ${row.id} | ${row.criterion} | ${row.status === "cumple" ? "cumple" : "incumple"} |`);
  });
  lines.push("", "### Observaciones", `- ${duplicationLine(duplicates)}`);
  return lines.join("\n");
}

function duplicationLine(report) {
  if (!report || report.pending || report.totalLines === 0) {
    return "Duplicación: el escaneo no dejó un análisis de bloques.";
  }
  return `Duplicación medida: ${report.percent} % (${report.duplicatedLines} de ${report.totalLines} líneas, ${report.blockCount} bloques).`;
}

function severityLabel(severity) {
  if (severity === "HIGH") return "Alta";
  if (severity === "LOW") return "Baja";
  return "Media";
}

function list(values) {
  return values?.length ? values.join(", ") : "ninguno";
}
