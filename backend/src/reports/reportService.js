/**
 * Construye el informe de progreso a partir del último escaneo, la puntuación de calidad y las propuestas.
 * El análisis pesa 25, el desarrollo 50 y QA 25.
 * El desarrollo permanece en 0 en esta fase, como exige el contrato del informe.
 * Las propuestas siguen alimentando la lista de pendientes. No mueven el porcentaje.
 * downloadReport devuelve Markdown o PDF y registra REPORT_EXPORTED.
 * @param {string} projectId Proyecto al que pertenece el informe.
 * @returns {Promise<object>} Áreas, porcentajes, hecho, pendiente, riesgos e historial de escaneos.
 * Un llamador anónimo no puede descargar el archivo.
 * Los hallazgos altos se listan como riesgos. Otras severidades quedan en la lista de pendientes.
 * Los resúmenes del historial omiten rutas de archivos.
 */
import { recordAudit } from "../audit/auditService.js";
import { forbidden, projectNotFound } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { findingApplies } from "../quality/auditScope.js";
import { QualityAudit } from "../quality/qualityService.js";
import { Scan, toScan } from "../scans/scanModel.js";
import { ChatMessage } from "../chat/chatService.js";
import { ChangeProposal } from "../developer/changeProposalModel.js";
import { peekScanNote, readLocalNodeEvidence, readLocalReadme } from "../scans/scanNotes.js";
import { auditCriteria } from "./criteriaAuditor.js";
import { markdown } from "./markdown.js";
import { writePdf } from "./pdf.js";

const ANALYSIS_WEIGHT = 25;
const DEVELOPMENT_WEIGHT = 50;
const QA_WEIGHT = 25;

const FAILURES = {
  clone_failed: "No se pudo clonar el repositorio.",
  authentication_failed: "GitHub rechazó el acceso. Revisa el token.",
  branch_not_found: "La rama no existe en el repositorio.",
  token_unreadable: "No se pudo leer el token guardado.",
  token_key_missing: "El servidor no está listo para guardar tokens.",
  scan_failed: "El escaneo no pudo terminar.",
  interrupted: "El escaneo se interrumpió.",
};

const AGENT_LABELS = {
  ANALYST: "Analista",
  DEVELOPER: "Desarrollador",
  QA: "QA",
};

export async function buildReport(projectId) {
  const project = await Project.findById(projectId);
  if (!project) {
    throw projectNotFound();
  }
  const scans = await Scan.find({ projectId }).sort({ startedAt: -1 });
  const latest = scans[0] ?? null;
  const analysis = latest ? latest.percent : 0;
  const quality = await QualityAudit.findOne({ projectId }).sort({ createdAt: -1 });
  const qa = quality ? quality.score : 0;
  const proposals = await ChangeProposal.find({ projectId });
  const development = 0;
  const overall = Math.floor((analysis * ANALYSIS_WEIGHT + development * DEVELOPMENT_WEIGHT + qa * QA_WEIGHT) / 100);
  const history = scans.map((scan) => toScan(scan, { summary: true }));
  return {
    projectId: project._id,
    owner: project.owner,
    name: project.name,
    branch: project.branch,
    overallPercent: overall,
    areas: [
      { id: "ANALYSIS", label: "Análisis", weightPercent: ANALYSIS_WEIGHT, percent: analysis },
      { id: "DEVELOPMENT", label: "Desarrollo", weightPercent: DEVELOPMENT_WEIGHT, percent: development },
      { id: "QA", label: "QA", weightPercent: QA_WEIGHT, percent: qa },
    ],
    done: await done(project, latest, quality, proposals),
    pending: pending(latest, quality, proposals),
    risks: risks(latest, quality),
    history,
  };
}

export async function downloadReport(user, projectId, format, ipAddress, sessionId = null) {
  if (!user) {
    throw forbidden();
  }
  const content = await buildReport(projectId);
  const extension = format === "pdf" ? ".pdf" : ".md";
  const filename = `informe-${content.owner}-${content.name}${extension}`;
  const body = format === "pdf"
    ? await writePdf({ report: content, executive: await executiveFor(content), sessionId, generatedAt: new Date() })
    : Buffer.from(markdown(content), "utf8");
  await recordAudit(user.id, "REPORT_EXPORTED", "report", projectId, `format=${format}`, ipAddress);
  return {
    filename,
    mediaType: format === "pdf" ? "application/pdf" : "text/markdown;charset=UTF-8",
    body,
  };
}

async function executiveFor(content) {
  const project = await Project.findById(content.projectId);
  const scan = await Scan.findOne({ projectId: content.projectId, status: "COMPLETED" }).sort({ startedAt: -1 });
  const quality = await QualityAudit.findOne({ projectId: content.projectId }).sort({ createdAt: -1 });
  const noted = scan ? peekScanNote(scan._id) : null;
  const readme = noted?.readme || await readLocalReadme(project?.repositoryUrl);
  return auditCriteria({
    project,
    scan,
    audit: quality ? { score: quality.score, findings: quality.findings.filter((item) => findingApplies(item, scan?.paths || [])) } : null,
    readme,
    nodeEvidence: noted?.node || await readLocalNodeEvidence(project?.repositoryUrl),
  });
}

async function done(project, latest, quality, proposals) {
  const items = [`Repositorio ${project.owner}/${project.name} conectado en la rama ${project.branch}.`];
  if (latest && latest.status === "COMPLETED") {
    items.push(`Escaneo completado: ${count(latest.filesRead, "archivo leído", "archivos leídos")} y ${count(latest.filesSkipped, "omitido", "omitidos")}.`);
  }
  if (quality) {
    items.push(`Puntuación de calidad: ${quality.score} de 100.`);
  }
  const applied = proposals.filter((item) => item.status === "APPLIED").length;
  if (applied > 0) {
    items.push(`${count(applied, "propuesta aplicada en una rama segura", "propuestas aplicadas en una rama segura")}.`);
  }
  for (const agent of ["ANALYST", "DEVELOPER", "QA"]) {
    const messages = await ChatMessage.countDocuments({ projectId: project._id, agent });
    if (messages > 0) {
      items.push(`${AGENT_LABELS[agent]}: ${count(messages, "mensaje en el chat", "mensajes en el chat")}.`);
    }
  }
  return items;
}

function pending(latest, quality, proposals) {
  const items = [];
  if (!latest) {
    items.push("Todavía no se ha escaneado.");
  } else if (latest.status === "RUNNING") {
    items.push(`El escaneo sigue en curso (${latest.percent} %).`);
  } else if (latest.status === "FAILED") {
    items.push("Hay que repetir el escaneo.");
  } else if (latest.filesRead === 0) {
    items.push("El escaneo no leyó archivos.");
  }
  const open = proposals.filter((item) => item.status === "PENDING" || item.status === "APPROVED").length;
  if (proposals.length === 0) {
    items.push("El desarrollo todavía no tiene tareas.");
  } else if (open > 0) {
    items.push(`Hay ${count(open, "propuesta pendiente de decidir o aplicar", "propuestas pendientes de decidir o aplicar")}.`);
  }
  if (!quality) {
    items.push("QA todavía no tiene revisión.");
  } else {
    if (quality.mediumCount > 0) {
      items.push(`Hay ${count(quality.mediumCount, "hallazgo de severidad media", "hallazgos de severidad media")}.`);
    }
    if (quality.lowCount > 0) {
      items.push(`Hay ${count(quality.lowCount, "hallazgo de severidad baja", "hallazgos de severidad baja")}.`);
    }
  }
  return items;
}

function risks(latest, quality) {
  const items = [];
  if (latest && latest.status === "FAILED") {
    items.push(FAILURES[latest.errorCode] || "El escaneo falló.");
  }
  if (latest && (latest.status === "COMPLETED" || latest.status === "FAILED") && latest.filesSkipped > 0) {
    items.push(`El último escaneo omitió ${count(latest.filesSkipped, "archivo o carpeta", "archivos o carpetas")} (exclusiones, enlaces o archivos que no se pudieron leer).`);
  }
  if (!latest || latest.status !== "COMPLETED") {
    items.push("No hay un escaneo completado, así que el chat no puede citar archivos.");
  }
  if (quality) {
    for (const finding of quality.findings.filter((item) => findingApplies(item, latest?.paths || []))) {
      if (finding.severity === "HIGH") {
        items.push(`${finding.path}: ${finding.detail}`);
      }
    }
  }
  if (items.length === 0) {
    items.push("No hay riesgos registrados.");
  }
  return items;
}

function count(value, singular, plural) {
  return `${value} ${Number(value) === 1 ? singular : plural}`;
}
