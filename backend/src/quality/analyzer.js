/**
 * Puntúa un escaneo a partir de mediciones de archivos. El texto fuente nunca se almacena.
 * Un hallazgo alto resta 15 puntos, uno medio 8 y uno bajo 3.
 * Archivos generados, pruebas y documentación omiten las reglas que eran falsos positivos.
 * Solo un servicio crítico, una página o un motor de auditoría necesita su propio archivo de prueba.
 * La configuración expuesta es un archivo de datos, no un módulo fuente como passwords.js.
 *
 * @param {Array<object>|null|undefined} measurements Archivos ya medidos por el escáner.
 * @returns {{ score: number, findings: object[] }} Puntuación y hallazgos.
 */
import {
  findingApplies,
  isExposedConfig,
  skipsCommentRule,
  skipsDuplicateRule,
  skipsLargeFileRule,
  skipsMarkerRule,
  sourceNeedsTest,
} from "./auditScope.js";

const HIGH_PENALTY = 15;
const MEDIUM_PENALTY = 8;
const LOW_PENALTY = 3;
const LARGE_FILE_LINES = 300;
const COMMENT_FILE_LINES = 50;
const TASK_MARKER = "TO" + "DO";
const FIX_MARKER = "FIX" + "ME";

export function analyze(measurements) {
  const files = measurements ?? [];
  const paths = files.map((file) => file.path);
  const findings = [];
  for (const file of files) {
    if (!skipsLargeFileRule(file.path) && file.lineCount > LARGE_FILE_LINES) {
      findings.push(finding(file.path, "MEDIUM", "LARGE_FILE", `Tiene ${file.lineCount} líneas.`));
    }
    if (sourceNeedsTest(file.path, paths)) {
      findings.push(finding(file.path, "MEDIUM", "MISSING_TEST", "No hay una prueba automatizada correspondiente."));
    }
    if (!skipsMarkerRule(file.path) && file.todoLineCount > 0) {
      findings.push(finding(file.path, "LOW", "TODOS", todoDetail(file)));
    }
    if (!skipsCommentRule(file.path) && file.lineCount > COMMENT_FILE_LINES && file.commentLineCount * 20 < file.lineCount) {
      findings.push(finding(file.path, "LOW", "LOW_COMMENTS", "Menos del 5 % de las líneas son comentarios."));
    }
    if (isExposedConfig(filename(file.path))) {
      findings.push(finding(file.path, "HIGH", "EXPOSED_CONFIG", "El nombre parece configuración expuesta."));
    }
  }
  findings.push(...duplicates(files));
  const kept = findings.filter((item) => findingApplies(item, paths));
  kept.sort(byFinding);
  return { score: score(kept), findings: kept };
}

function duplicates(files) {
  const groups = new Map();
  for (const file of files) {
    if (file.byteLength === 0 || skipsDuplicateRule(file.path)) {
      continue;
    }
    const paths = groups.get(file.contentHash) ?? [];
    paths.push(file.path);
    groups.set(file.contentHash, paths);
  }
  const findings = [];
  for (const paths of groups.values()) {
    if (paths.length < 2) {
      continue;
    }
    const sorted = [...paths].sort();
    for (const filePath of sorted) {
      const others = sorted.filter((candidate) => candidate !== filePath).join(", ");
      findings.push(finding(filePath, "MEDIUM", "DUPLICATE", `Coincide con ${others}.`));
    }
  }
  return findings;
}

function todoDetail(file) {
  const lines = Array.isArray(file.markerLines) ? file.markerLines : [];
  const where = lines.length > 0 ? ` Línea ${lines[0]}.` : "";
  return `Contiene ${file.todoLineCount} líneas con ${TASK_MARKER} o ${FIX_MARKER}.${where}`;
}

function filename(filePath) {
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
  return slash < 0 ? filePath : filePath.slice(slash + 1);
}

function finding(filePath, severity, kind, detail) {
  return { path: filePath, severity, kind, detail };
}

function score(findings) {
  let penalty = 0;
  for (const item of findings) {
    if (item.severity === "HIGH") {
      penalty += HIGH_PENALTY;
    } else if (item.severity === "MEDIUM") {
      penalty += MEDIUM_PENALTY;
    } else {
      penalty += LOW_PENALTY;
    }
  }
  return Math.min(100, Math.max(0, Math.round(100 - penalty)));
}

function byFinding(left, right) {
  const rank = severityRank(left.severity) - severityRank(right.severity);
  if (rank !== 0) {
    return rank;
  }
  if (left.path !== right.path) {
    return left.path < right.path ? -1 : 1;
  }
  return left.kind < right.kind ? -1 : left.kind > right.kind ? 1 : 0;
}

function severityRank(severity) {
  if (severity === "HIGH") {
    return 0;
  }
  if (severity === "MEDIUM") {
    return 1;
  }
  return 2;
}
