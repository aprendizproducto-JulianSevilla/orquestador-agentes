import { criteriaScore } from "../chat/executiveParse.js";

/**
 * Etiquetas y utilidades de scan para el centro de mando del chat.
 * Coordinador, Analista, Dev y QA son los valores de enfoque guardados en cada mensaje.
 * Un mensaje fuente es una URL de GitHub, un par owner/repo o una ruta absoluta de carpeta.
 * El texto de etapa sigue el porcentaje del scan en vivo. El payload del scan solo conserva campos que envía la API.
 * Un scan terminado indica archivos leídos y criterios contados en el hilo.
 */
export const FOCUS = [
  { value: "COORDINATOR", label: "Coordinador", badge: "badge-coordinator" },
  { value: "ANALYST", label: "Analista", badge: "badge-analyst" },
  { value: "DEVELOPER", label: "Dev", badge: "badge-developer" },
  { value: "QA", label: "QA", badge: "badge-qa" },
];

const SOURCE_FILE = /\.(js|jsx|mjs|cjs|ts|tsx|py|java|css|md|json|yml|yaml|html|xml|txt)$/i;

/**
 * @param {string} agent Id de agente almacenado, incluidos mensajes antiguos ANALYST.
 * @returns {{ label: string, badge: string }} Rol visible.
 */
export function roleMeta(agent) {
  return FOCUS.find((item) => item.value === agent) || FOCUS[0];
}

/**
 * @param {object|null} scan Último payload del scan.
 * @returns {string} Estado en vivo mostrado en el banner.
 */
export function stageText(scan) {
  const percent = scan?.percent ?? 0;
  if (scan?.stage === "completed" || percent >= 90) {
    return "QA está verificando pruebas y emitiendo el dictamen final...";
  }
  if (percent >= 40) {
    return "Dev está auditando arquitectura, seguridad y duplicados...";
  }
  if (percent >= 15 || scan?.stage === "reading" || scan?.stage === "counting") {
    return "El analista está trazando los criterios del README contra el código...";
  }
  return "El coordinador está leyendo el repositorio...";
}

/**
 * @param {object|null} scan Último payload del scan.
 * @param {object[]|undefined} messages Mensajes del hilo abierto.
 * @returns {string} Estado completado con los conteos que el payload tiene en realidad.
 */
export function readyText(scan, messages) {
  const parts = [];
  if (typeof scan?.filesRead === "number") {
    parts.push(`${scan.filesRead} archivos`);
  }
  const score = criteriaScore(messages);
  if (score) {
    parts.push(`${score.passed}/${score.total} criterios`);
  } else {
    const criteria = criteriaEvaluated(messages);
    if (criteria != null) {
      parts.push(`${criteria} criterios evaluados`);
    }
  }
  const suffix = parts.length > 0 ? ` (${parts.join(", ")})` : "";
  return `Listo — Escaneo completado${suffix}`;
}

function criteriaEvaluated(messages) {
  const source = (messages || []).map((item) => String(item?.content || "")).join("\n");
  const match = source.match(/Criterios:\s*(\d+)\s*evaluados/i);
  return match ? Number(match[1]) : null;
}

/**
 * @param {object[]|undefined} messages Hilo en orden cronológico.
 * @returns {boolean} true cuando el último mensaje fuente aún no tiene respuesta del coordinador.
 */
export function needsBriefing(messages) {
  const list = messages || [];
  const lastUser = [...list].reverse().find((item) => item.role === "USER");
  if (!lastUser || !isSourceMessage(lastUser.content)) {
    return false;
  }
  return !list.some((item) => item.role === "ASSISTANT" && item.agent === "COORDINATOR" && item.createdAt > lastUser.createdAt);
}

/**
 * @param {object[]|undefined} messages Hilo en orden cronológico.
 * @returns {string|null} Mensaje de QA que cierra un análisis fuente.
 */
export function verdictMessageId(messages) {
  const list = messages || [];
  const source = [...list].reverse().find((item) => item.role === "USER" && isSourceMessage(item.content));
  if (!source) {
    return null;
  }
  const verdict = list.find((item) => (
    item.role === "ASSISTANT"
    && item.agent === "QA"
    && item.createdAt > source.createdAt
    && String(item.content).includes("Veredicto final")
  ));
  return verdict?.id || null;
}

export function isSourceMessage(message) {
  const text = String(message || "").trim();
  if (/^https:\/\/github\.com\//i.test(text)) {
    return true;
  }
  if (/^[A-Za-z]:[\\/]/.test(text) || text.startsWith("/") || text.startsWith("\\\\")) {
    return true;
  }
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(text);
  return Boolean(match) && !SOURCE_FILE.test(match[2]);
}

/**
 * @param {object} payload Evento de progreso o documento de scan.
 * @param {string} projectId Proyecto al que pertenece el scan.
 * @returns {object} Campos de scan que renderiza la página.
 */
export function normalizeScan(payload, projectId) {
  return {
    id: payload.id ?? payload.scanId,
    projectId: payload.projectId ?? projectId,
    status: payload.status,
    percent: payload.percent ?? 0,
    filesRead: payload.filesRead ?? 0,
    filesSkipped: payload.filesSkipped ?? 0,
    paths: payload.paths ?? [],
    stage: payload.stage ?? "",
    errorCode: payload.errorCode ?? null,
    errorMessage: payload.errorMessage ?? null,
    finishedAt: payload.finishedAt ?? null,
    linesRead: payload.linesRead,
  };
}
