/**
 * Builds the executive criteria audit from a README and a finished scan.
 * Criteria are headings and list items. A missing README stays an empty table.
 * A criterion fails when a named file is absent, or when CI, tests, or quality do not match the sentence.
 * Quality findings become H1..Hn. The verdict passes only when failedCount is 0.
 * The README text is not stored. Callers pass the text they already read.
 */
import { criteriaFrom, lineOf, meets } from "../chat/auditFormat.js";

const SOURCE = /\.(js|jsx|py|java)$/i;
const TITLES = {
  LARGE_FILE: "Archivo demasiado grande",
  MISSING_TEST: "Falta la prueba",
  TODOS: "Marcador pendiente",
  LOW_COMMENTS: "Pocos comentarios",
  EXPOSED_CONFIG: "Configuración expuesta",
  DUPLICATE: "Contenido duplicado",
};
const IMPACT = {
  HIGH: "Riesgo alto para la revisión.",
  MEDIUM: "Riesgo medio para la revisión.",
  LOW: "Riesgo bajo para la revisión.",
};
const SOLUTION = {
  LARGE_FILE: "Dividir el archivo para que quede en 300 líneas o menos.",
  MISSING_TEST: "Añadir la pareja de prueba del archivo.",
  TODOS: "Resolver el marcador o quitarlo del archivo.",
  LOW_COMMENTS: "Documentar el archivo hasta superar el 5 % de comentarios.",
  EXPOSED_CONFIG: "Quitar el archivo sensible del repositorio.",
  DUPLICATE: "Dejar una sola copia del contenido repetido.",
};

/**
 * @param {{ project: object|null, scan: object|null, audit: object|null, readme: object|null }} input Scan context.
 * @returns {object} Verdict, metrics, findings, QA files, criteria, and observations.
 */
export function auditCriteria({ project, scan, audit, readme }) {
  const paths = scan?.paths || [];
  const stored = audit?.findings || [];
  const criteria = criteriaFrom(readme).map((item, index) => ({
    id: `C${index + 1}`,
    criterion: item.text,
    status: criterionStatus(item.text, paths, stored),
  }));
  const findings = stored.map((item, index) => toFinding(item, index));
  const criteriaFailed = criteria.filter((item) => item.status !== "cumple").length;
  const failed = criteriaFailed + findings.length;
  const evaluated = criteria.length + findings.length;
  return {
    verdict: failed === 0 ? "APROBADO/PASS" : "REPROBADO/FAIL",
    motivo: motive(project, criteria.length, failed, findings.length, readme),
    metrics: { evaluated, passed: evaluated - failed, failed },
    findings,
    qaStatus: qaStatus(paths),
    criteriaTable: criteria,
    observations: observations(stored, paths),
  };
}

function criterionStatus(text, paths, findings) {
  if (!meets(text, paths)) {
    return "no cumple";
  }
  const lower = text.toLowerCase();
  if (/\bci\b|workflow|github actions/.test(lower) && !hasWorkflow(paths)) {
    return "no cumple";
  }
  if (/prueba|\btests?\b/.test(lower) && !paths.some((item) => isTest(filename(item)))) {
    return "no cumple";
  }
  if (/calidad|hallazgo/.test(lower) && findings.some((item) => item.severity === "HIGH")) {
    return "no cumple";
  }
  return "cumple";
}

function hasWorkflow(paths) {
  return paths.some((item) => item.includes(".github/workflows/") && /\.ya?ml$/i.test(item));
}

function toFinding(item, index) {
  return {
    id: `H${index + 1}`,
    title: TITLES[item.kind] || item.kind,
    severity: item.severity,
    whatFailed: item.detail,
    location: `${item.path}:${lineOf(item)}`,
    impact: IMPACT[item.severity] || "Afecta la revisión.",
    solution: SOLUTION[item.kind] || "Revisar el archivo indicado.",
  };
}

function qaStatus(paths) {
  const names = new Set(paths.map((item) => filename(item)));
  const existing = [];
  const missing = [];
  for (const filePath of paths) {
    const name = filename(filePath);
    if (isTest(name)) {
      existing.push(filePath);
    } else if (SOURCE.test(name) && !hasPartner(name, names)) {
      missing.push(filePath);
    }
  }
  return { existing, missing };
}

function observations(findings, paths) {
  const copies = findings.filter((item) => item.kind === "DUPLICATE");
  const secrets = findings.filter((item) => item.kind === "EXPOSED_CONFIG");
  return [
    copies.length === 0
      ? "Duplicación: no hay archivos con el mismo contenido."
      : `Duplicación: ${copies.length} archivo(s) coinciden con otro.`,
    "Alcance: el informe usa el README leído en el escaneo o la carpeta local. El contenido no se guarda en MongoDB.",
    secrets.length === 0
      ? "Seguridad: el análisis no marcó nombres con secret, credential o password."
      : `Seguridad: ${secrets.map((item) => item.path).join(", ")}.`,
    paths.length === 0 ? "El escaneo no dejó rutas para contrastar." : `Rutas contrastadas: ${paths.length}.`,
  ];
}

function motive(project, criteriaCount, failed, qualityCount, readme) {
  const name = project ? `${project.owner}/${project.name}` : "el proyecto";
  if (!readme?.text) {
    return failed === 0
      ? `${name}: no hay README.md con criterios y no hay hallazgos de calidad.`
      : `${name}: no hay README.md con criterios. Hay ${qualityCount} hallazgo(s) de calidad.`;
  }
  return failed === 0
    ? `${name}: ${criteriaCount} criterio(s) del README cumplen y no hay hallazgos de calidad.`
    : `${name}: ${failed} comprobación(es) no cumplen, incluidas ${qualityCount} de calidad.`;
}

function hasPartner(name, names) {
  const stem = name.replace(/\.(jsx|js|py|java)$/i, "");
  const lower = name.toLowerCase();
  if (lower.endsWith(".java")) {
    return names.has(`${stem}Test.java`);
  }
  if (lower.endsWith(".py")) {
    return names.has(`test_${stem}.py`) || names.has(`${stem}_test.py`);
  }
  return [`${stem}.test.js`, `${stem}.spec.js`, `${stem}.test.jsx`, `${stem}.spec.jsx`].some((item) => names.has(item));
}

function isTest(name) {
  const lower = name.toLowerCase();
  return lower.includes(".test.") || lower.includes(".spec.") || lower.startsWith("test_") || /Test\.java$/i.test(name);
}

function filename(filePath) {
  const parts = String(filePath).split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
