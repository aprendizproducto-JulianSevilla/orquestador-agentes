/**
 * Writes the single coordinator dictamen from measured criteria, findings, and duplicate blocks.
 * Status words stay cumple or incumple so the executive report can parse them.
 * A missing duplicate report is stated. No percentage is estimated.
 * Each rendered finding is checked again with the current audit scope.
 */
import { findingApplies } from "../quality/auditScope.js";

export function dictamenMarkdown({ project, executive, duplicates, paths = [] }) {
  const name = project ? `${project.owner}/${project.name}` : "el proyecto";
  const findings = (executive.findings || []).filter((item) => findingApplies(item, paths));
  const failed = executive.metrics.failed > 0 || executive.verdict.startsWith("REPROBADO");
  const lines = [
    "## Informe ejecutivo",
    `Proyecto: ${name}`,
    `Veredicto: ${failed ? "fail" : "pass"}`,
    `Motivo: ${executive.motivo}`,
    `Criterios: ${executive.metrics.evaluated} evaluados, ${executive.metrics.passed} cumplen, ${executive.metrics.failed} fallan.`,
    "",
    "### Fallos",
  ];
  if (findings.length === 0) {
    lines.push("Ninguno.");
  }
  findings.forEach((item, index) => {
    lines.push(`#### H${index + 1}. ${item.title} | ${severityLabel(item.severity)}`);
    lines.push(`Qué: ${item.whatFailed}`);
    lines.push(`Dónde: \`${item.location}\``);
    lines.push(`Impacto: ${item.impact}`);
    lines.push(`Solución: ${item.solution}`);
  });
  lines.push("", "### Pruebas", `Existen: ${list(executive.qaStatus.existing)}`, `Faltan: ${list(executive.qaStatus.missing)}`);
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
