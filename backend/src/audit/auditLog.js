/**
 * Lee eventos de audit para la pantalla de registros y estima minutos desde tiempos almacenados.
 * Los minutos de Analista son duraciones de scan completados. Los de Desarrollador hasta que se decide una propuesta.
 * Los minutos de QA son los huecos entre un handoff de QA y el siguiente en la misma tarea.
 * Los filtros coinciden con agent, level y la consulta de texto. No se incluyen secretos.
 *
 * @param {object} query agent, level y q de la petición.
 * @returns {Promise<{ events: object[], timeByAgent: object }>} Eventos visibles y los tres totales.
 */
import { AuditEvent } from "./auditService.js";
import { ChangeProposal } from "../developer/changeProposalModel.js";
import { Scan } from "../scans/scanModel.js";
import { Task } from "../tasks/taskModel.js";

const LABELS = {
  SCAN_STARTED: "Escaneo iniciado",
  SCAN_COMPLETED: "Escaneo completado",
  SCAN_FAILED: "Escaneo fallido",
  PROJECT_CREATED: "Proyecto conectado",
  PROJECT_DELETED: "Proyecto eliminado",
  PROPOSALS_GENERATED: "Propuestas generadas",
  PROPOSAL_APPROVED: "Propuesta aprobada",
  PROPOSAL_REJECTED: "Propuesta rechazada",
  PROPOSAL_APPLIED: "Propuesta aplicada",
  REPORT_EXPORTED: "Informe exportado",
  CHAT_MESSAGE: "Mensaje en el chat",
  CHAT_CLEARED: "Chat limpiado",
  SESSION_CREATED: "Sesión de chat creada",
  SESSION_RENAMED: "Sesión de chat renombrada",
  SESSION_DELETED: "Sesión de chat eliminada",
  LOGIN_SUCCESS: "Inicio de sesión",
  LOGIN_FAILURE: "Inicio de sesión rechazado",
  LOGIN_DENIED: "Inicio de sesión denegado",
  LOGOUT: "Cierre de sesión",
  GITHUB_LINKED: "GitHub vinculado",
  ADMIN_SEEDED: "Administrador inicial",
  USER_INVITED: "Usuario invitado",
  USER_ROLE_CHANGED: "Rol actualizado",
  USER_REMOVED: "Acceso retirado",
  TASK_CREATED: "Tarea creada",
  TASK_APPROVED: "Tarea aprobada",
  TASK_CHANGES_REQUESTED: "Ajustes pedidos",
  TASK_REJECTED: "Tarea rechazada",
  TASK_ADVANCED: "Tarea avanzada",
  TASK_PAUSED: "Tarea pausada",
  TASK_REASSIGNED: "Tarea reasignada",
  AGENT_CONFIG_UPDATED: "Configuración de agentes actualizada",
};

const CHAT_AGENT = { ANALYST: "ANALISTA", COORDINATOR: "COORDINADOR", DEVELOPER: "DESARROLLADOR", QA: "QA" };

export function labelFor(action) {
  return LABELS[action] || action;
}

export async function queryAuditLog(query = {}) {
  const events = await AuditEvent.find().sort({ createdAt: -1 }).limit(200);
  const visible = events
    .map(toEvent)
    .filter((event) => matches(event, query));
  return { events: visible.slice(0, 50), timeByAgent: await timeByAgent() };
}

function toEvent(event) {
  return {
    id: event._id,
    at: event.createdAt.toISOString(),
    agent: agentOf(event),
    level: levelOf(event.action),
    label: labelFor(event.action),
    detail: event.detail || "",
  };
}

function agentOf(event) {
  if (event.action.startsWith("SCAN_")) {
    return "ANALISTA";
  }
  if (event.action.startsWith("PROPOSAL")) {
    return "DESARROLLADOR";
  }
  if (event.action.startsWith("TASK_")) {
    return "DESARROLLADOR";
  }
  if (event.action === "AGENT_CONFIG_UPDATED") {
    return "QA";
  }
  if (event.action === "CHAT_MESSAGE") {
    const match = String(event.detail || "").match(/agent=([A-Z]+)/);
    return match ? CHAT_AGENT[match[1]] || null : null;
  }
  return null;
}

function levelOf(action) {
  if (action.endsWith("_FAILED") || action === "LOGIN_FAILURE" || action === "LOGIN_DENIED") {
    return "ERROR";
  }
  if (action === "PROPOSAL_REJECTED" || action === "TASK_REJECTED" || action === "TASK_CHANGES_REQUESTED") {
    return "AVISO";
  }
  return "INFO";
}

function matches(event, query) {
  const agent = query.agent && query.agent !== "TODOS" ? query.agent : "";
  const level = query.level && query.level !== "TODOS" ? query.level : "";
  if (agent && event.agent !== agent) {
    return false;
  }
  if (level && event.level !== level) {
    return false;
  }
  const text = String(query.q || "").trim().toLowerCase();
  if (!text) {
    return true;
  }
  return `${event.label} ${event.detail}`.toLowerCase().includes(text);
}

async function timeByAgent() {
  const [scans, proposals, tasks] = await Promise.all([
    Scan.find({ status: "COMPLETED", finishedAt: { $ne: null } }).select("startedAt finishedAt"),
    ChangeProposal.find({ decidedAt: { $ne: null } }).select("createdAt decidedAt"),
    Task.find().select("handoffs"),
  ]);
  const analyst = scans.reduce((sum, scan) => sum + (scan.finishedAt - scan.startedAt), 0);
  const developer = proposals.reduce((sum, proposal) => sum + (proposal.decidedAt - proposal.createdAt), 0);
  let qa = 0;
  for (const task of tasks) {
    const items = task.handoffs || [];
    for (let index = 0; index < items.length - 1; index += 1) {
      if (items[index].agent === "QA") {
        qa += new Date(items[index + 1].timestamp) - new Date(items[index].timestamp);
      }
    }
  }
  return {
    ANALISTA: Math.round(analyst / 60000),
    DESARROLLADOR: Math.round(developer / 60000),
    QA: Math.round(qa / 60000),
  };
}
