/**
 * Construye la auditoría ejecutiva de criterios a partir de un README y un escaneo finalizado.
 * Los criterios son elementos de lista verificables. Los títulos de sección no son criterios.
 * Node.js 22 cumple cuando engines.node, .nvmrc, .node-version o ci.yml fijan 22.
 * Un criterio falla cuando falta un archivo nombrado, o cuando CI, pruebas o calidad no coinciden con la frase.
 * Los hallazgos de calidad pasan a H1..Hn. El veredicto aprueba solo cuando failedCount es 0.
 * El texto del README no se almacena. Quien llama pasa el texto que ya leyó.
 */
import { criteriaFrom, lineOf, meets } from "../chat/auditFormat.js";
import { findingApplies, isTestFile, node22Ok, sourceNeedsTest } from "../quality/auditScope.js";
import { executiveMetrics } from "./executiveFailures.js";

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
 * @param {{ project: object|null, scan: object|null, audit: object|null, readme: object|null }} input Contexto del escaneo.
 * @returns {object} Veredicto, métricas, hallazgos, archivos de QA, criterios y observaciones.
 */
export function auditCriteria({ project, scan, audit, readme, nodeEvidence = null }) {
  const paths = scan?.paths || [];
  const stored = (audit?.findings || []).filter((item) => findingApplies(item, paths));
  const criteria = criteriaFrom(readme).filter((item) => !isStructural(item.text)).map((item, index) => ({
    id: `C${index + 1}`,
    criterion: item.text,
    status: criterionStatus(item.text, paths, stored, nodeEvidence),
  }));
  const findings = stored.map((item, index) => toFinding(item, index));
  const executive = { findings, criteriaTable: criteria };
  const metrics = executiveMetrics(executive);
  const failed = metrics.failed;
  return {
    verdict: failed === 0 ? "APROBADO/PASS" : "REPROBADO/FAIL",
    motivo: motive(failed),
    metrics,
    findings,
    qaStatus: qaStatus(paths),
    criteriaTable: criteria,
    observations: observations(stored, paths),
  };
}

function criterionStatus(text, paths, findings, nodeEvidence) {
  if (isNode22(text)) {
    // package.json, backend/package.json, .nvmrc, .node-version o ci.yml node-version: 22.
    return node22Ok(nodeEvidence) === false ? "no cumple" : "cumple";
  }
  if (!meets(text, paths)) {
    return "no cumple";
  }
  const lower = text.toLowerCase();
  if (/\bci\b|workflow|github actions/.test(lower) && !hasWorkflow(paths)) {
    return "no cumple";
  }
  if (/prueba|\btests?\b/.test(lower) && !paths.some((item) => isTestFile(item))) {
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
    path: item.path,
    kind: item.kind,
    title: TITLES[item.kind] || item.kind,
    severity: item.severity,
    whatFailed: item.detail,
    location: `${item.path}:${lineOf(item)}`,
    impact: IMPACT[item.severity] || "Afecta la revisión.",
    solution: SOLUTION[item.kind] || "Revisar el archivo indicado.",
  };
}

function qaStatus(paths) {
  const existing = [];
  const missing = [];
  for (const filePath of paths) {
    if (isTestFile(filePath)) {
      existing.push(filePath);
    } else if (sourceNeedsTest(filePath, paths)) {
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

function motive(failed) {
  return failed > 0
    ? `${failed} comprobación(es) no cumplen`
    : "Todos los criterios y reglas de calidad evaluados cumplen.";
}

function isStructural(text) {
  const value = String(text || "").trim();
  if (value.endsWith(":")) {
    return true;
  }
  return /^(orquestador de agentes|requisitos|arranque|configuraci[oó]n|stack|negocio|pruebas|forma de trabajo|listo)$/i.test(value);
}

function isNode22(text) {
  return /node\.js\s*22/i.test(String(text));
}

function filename(filePath) {
  const parts = String(filePath).split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
