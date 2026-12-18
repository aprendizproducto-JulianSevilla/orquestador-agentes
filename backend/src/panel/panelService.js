/**
 * Resume el panel principal desde proyectos, scans, audits y propuestas almacenados.
 * Los conteos se leen de MongoDB. Los datos ausentes quedan null, no un número estimado.
 * El proyecto activo es el repositorio conectado más recientemente.
 * Las filas de agente describen el último scan, la cola de propuestas y la última puntuación de calidad.
 * La actividad son los eventos de audit más recientes, incluidos los que escribe un scan.
 *
 * @param {Date} [now] Reloj para decidir qué scans terminaron hoy.
 * @returns {Promise<object>} Proyecto, KPIs, filas de agente y actividad.
 */
import { labelFor } from "../audit/auditLog.js";
import { AuditEvent } from "../audit/auditService.js";
import { ChangeProposal } from "../developer/changeProposalModel.js";
import { Project } from "../projects/projectModel.js";
import { QualityAudit } from "../quality/qualityService.js";
import { Scan } from "../scans/scanModel.js";

export function createPanelService() {
  return {
    summary(now = new Date()) {
      return buildPanelSummary(now);
    },
  };
}

async function buildPanelSummary(now) {
  const project = await Project.findOne().sort({ createdAt: -1 });
  const projectId = project?._id ?? null;
  const dayStart = startOfUtcDay(now);
  const [activeExecutions, completedToday, completed, latestScan, quality, proposals, activity] = await Promise.all([
    Scan.countDocuments({ status: "RUNNING" }),
    Scan.countDocuments({ status: "COMPLETED", finishedAt: { $gte: dayStart } }),
    Scan.find({ status: "COMPLETED", finishedAt: { $ne: null } }).select("startedAt finishedAt"),
    projectId ? Scan.findOne({ projectId }).sort({ startedAt: -1 }) : null,
    projectId ? QualityAudit.findOne({ projectId }).sort({ createdAt: -1 }) : null,
    projectId ? ChangeProposal.find({ projectId }).select("status") : [],
    AuditEvent.find().sort({ createdAt: -1 }).limit(8),
  ]);

  return {
    project: project
      ? { id: project._id, owner: project.owner, name: project.name, branch: project.branch }
      : null,
    kpis: {
      activeExecutions,
      completedToday,
      qaApproval: quality ? quality.score : null,
      meanCycleMinutes: meanCycleMinutes(completed),
    },
    agents: [analyst(latestScan), developer(proposals), qa(quality)],
    activity: activity.map(toActivity),
  };
}

function analyst(scan) {
  if (!scan) {
    return row("ANALYST", "Analista", "Sin escaneo", 0, 0);
  }
  if (scan.status === "RUNNING") {
    return row("ANALYST", "Analista", "Escaneando el repositorio", scan.percent, 0);
  }
  if (scan.status === "FAILED") {
    return row("ANALYST", "Analista", "El último escaneo falló", scan.percent, 1);
  }
  return row("ANALYST", "Analista", "Escaneo completado", 100, 0);
}

function developer(proposals) {
  const total = proposals.length;
  const done = proposals.filter((item) => item.status === "APPROVED" || item.status === "APPLIED").length;
  const pending = proposals.filter((item) => item.status === "PENDING").length;
  const percent = total === 0 ? 0 : Math.floor((done * 100) / total);
  const task = total === 0 ? "Sin propuestas" : pending > 0 ? "Hay propuestas pendientes" : "Propuestas al día";
  return row("DEVELOPER", "Desarrollador", task, percent, pending);
}

function qa(audit) {
  if (!audit) {
    return row("QA", "QA", "Sin auditoría", 0, 0);
  }
  const queue = audit.highCount + audit.mediumCount + audit.lowCount;
  return row("QA", "QA", "Auditoría registrada", audit.score, queue);
}

function row(id, name, task, percent, queue) {
  return { id, name, task, percent, queue };
}

function meanCycleMinutes(scans) {
  if (scans.length === 0) {
    return null;
  }
  const totalMs = scans.reduce((sum, scan) => sum + (scan.finishedAt.getTime() - scan.startedAt.getTime()), 0);
  return Math.round(totalMs / scans.length / 60000);
}

function startOfUtcDay(now) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function toActivity(event) {
  return {
    id: event._id,
    at: event.createdAt.toISOString(),
    label: labelFor(event.action),
  };
}
