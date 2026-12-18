/**
 * Construye las cuatro respuestas de chat a partir de un escaneo finalizado, su auditoría y el texto del README.
 * Los criterios salen de encabezados y elementos de lista del README, con su número de línea real.
 * Los hallazgos provienen de la auditoría almacenada. No se inventa una puntuación si falta.
 * Las citas usan una línea medida cuando el hallazgo la indica, y la línea 1 en caso contrario.
 * La carpeta local y el clon no se almacenan. Solo se escribe este informe derivado.
 */
import { findingApplies } from "../quality/auditScope.js";
import { auditCriteria } from "../reports/criteriaAuditor.js";
import { dictamenMarkdown } from "../reports/dictamen.js";
import {
  cite, coverageText, criteriaFrom, folderTable, folders, languages, letter, lineOf, meets,
} from "./auditFormat.js";

/**
 * @param {{ project: object, scan: object, audit: object|null, readme: object|null }} input Contexto del escaneo.
 * @returns {Array<{ agent: string, content: string, citations: object[] }>} Cuatro mensajes de agente.
 */
export function buildAgentReport({ project, scan, audit, readme, duplicates = null, nodeEvidence = null }) {
  const paths = scan.paths || [];
  const findings = (audit?.findings || []).filter((item) => findingApplies(item, paths));
  const criteria = criteriaFrom(readme);
  const executive = auditCriteria({ project, scan, audit, readme, nodeEvidence });
  const dictamen = dictamenMarkdown({ project, executive, duplicates, paths });
  return [
    { agent: "COORDINATOR", content: `${coordinatorText(project, scan, paths)}\n\n${dictamen}`, citations: cite(paths, paths, findings) },
    { agent: "ANALYST", content: analystText(criteria, findings, paths), citations: cite(paths, criteria.map((item) => item.file).concat(findings.map((item) => item.path)), findings) },
    { agent: "DEVELOPER", content: developerText(paths, findings), citations: cite(paths, findings.map((item) => item.path), findings) },
    { agent: "QA", content: qaText(paths, audit, findings, executive), citations: cite(paths, findings.map((item) => item.path), findings) },
  ];
}

function coordinatorText(project, scan, paths) {
  const read = Number(scan.filesRead) || 0;
  const skipped = Number(scan.filesSkipped) || 0;
  return [
    "## Resumen",
    `- Proyecto ${project.owner}/${project.name}, rama ${project.branch}.`,
    `- ${read} de ${read + skipped} archivos leídos.`,
    `- Lenguajes: ${languages(paths)}.`,
    `- Estado: ${scan.status === "COMPLETED" ? "completado" : scan.status || "desconocido"}.`,
    "",
    "Coordino a Analista, Dev y QA sobre este escaneo.",
  ].join("\n");
}

function analystText(criteria, findings, paths) {
  const lines = ["## Criterios"];
  if (criteria.length === 0) {
    lines.push("No hay README.md con criterios. La estructura funcional sale de las carpetas escaneadas.");
  }
  criteria.forEach((item, index) => {
    lines.push(`- C${index + 1} (${item.path}:${item.line}): ${item.text}`);
  });
  lines.push("", "## Cumplimiento");
  if (criteria.length === 0) {
    lines.push("- No hay criterios del README para marcar.");
  }
  criteria.forEach((item, index) => {
    const met = meets(item.text, paths);
    lines.push(`- C${index + 1}: ${met ? "cumple" : "no cumple"}.`);
  });
  lines.push("", "## Hallazgos");
  const failed = findings.map((item, index) => `F${index + 1}`);
  if (findings.length === 0) {
    lines.push("- No hay hallazgos de incumplimiento en la auditoría.");
  }
  findings.forEach((item, index) => {
    lines.push(`- F${index + 1}: ${item.path}:${lineOf(item)} ${item.kind}. ${item.detail}`);
  });
  lines.push("", "## Preguntas abiertas");
  const questions = criteria.filter((item) => item.text.includes("?"));
  if (questions.length === 0) {
    lines.push("- El README no deja preguntas abiertas.");
  }
  questions.forEach((item) => lines.push(`- ${item.path}:${item.line} ${item.text}`));
  lines.push("", "## Rutas e interfaces", "", folderTable(paths));
  if (failed.length === 0) {
    lines.push("", "No hay F pendientes.");
  }
  return lines.join("\n");
}

function developerText(paths, findings) {
  const secrets = findings.filter((item) => item.kind === "EXPOSED_CONFIG");
  const copies = findings.filter((item) => item.kind === "DUPLICATE");
  const lines = [
    "## Arquitectura",
    `Módulos: ${folders(paths)}.`,
    "",
    "## Seguridad",
    secrets.length === 0
      ? "El análisis no marcó nombres con secret, credential o password, ni .env, .key o .pem."
      : secrets.map((item) => `- ${item.path}:${lineOf(item)} ${item.detail}`).join("\n"),
    "El escaneo no guarda el contenido de los archivos.",
    "",
    "## Duplicación",
    copies.length === 0 ? "No hay archivos con el mismo contenido." : copies.map((item) => `- ${item.path}: ${item.detail}`).join("\n"),
    "",
    "## Confirmación técnica",
  ];
  if (findings.length === 0) {
    lines.push("- No hay hallazgos que confirmar.");
  }
  findings.forEach((item, index) => {
    const missing = item.kind === "MISSING_TEST" ? ` Falta la pareja de prueba de ${filename(item.path)}.` : "";
    lines.push(`- F${index + 1}: ${item.severity} ${item.kind} en ${item.path}:${lineOf(item)}.${missing}`);
  });
  lines.push("", "No escribo en main.");
  return lines.join("\n");
}

function qaText(paths, audit, findings, executive) {
  const closing = `\n\nVeredicto final: ${executive.verdict}.\n${executive.motivo}`;
  if (!audit || typeof audit.score !== "number") {
    return `## Veredicto\nNo hay auditoría de calidad, así que no hay nota ni aprobación.${closing}`;
  }
  const high = findings.filter((item) => item.severity === "HIGH");
  const approved = audit.score >= 90 && high.length === 0;
  const risks = high.length === 0
    ? "No hay riesgos altos pendientes."
    : high.map((item) => `- ${item.path}:${lineOf(item)} ${item.detail}`).join("\n");
  return [
    "## Veredicto",
    `Nota ${audit.score} de 100, letra ${letter(audit.score)}.`,
    coverageText(paths),
    "",
    "## Riesgos altos",
    risks,
    "",
    `Estado: ${approved ? "Aprobado" : "No aprobado"}.`,
    closing.trim(),
  ].join("\n");
}

function filename(filePath) {
  const parts = String(filePath).split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
