/**
 * Enlaza cada change proposal con una tarea del pipeline.
 * stage, status y el resumen del diff salen de la propuesta y su patch.
 * Los conteos de QA usan los hallazgos del audit y las propuestas que siguen pending.
 * Una propuesta que ya tiene tarea se actualiza in situ. Los handoffs guardados se conservan.
 *
 * @param {string} projectId Proyecto activo.
 * @param {string} branch Base branch de ese proyecto.
 * @returns {Promise<void>} Se resuelve cuando cada propuesta tiene tarea.
 */
import crypto from "node:crypto";
import { ChangeProposal } from "../developer/changeProposalModel.js";
import { QualityAudit } from "../quality/qualityService.js";
import { Task } from "./taskModel.js";

const STAGE = {
  PENDING: "DESARROLLO",
  APPROVED: "QA",
  REJECTED: "COMPLETADO",
  APPLIED: "COMPLETADO",
};

const STATUS = {
  PENDING: "Pendiente aprobación",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  APPLIED: "Aprobada",
};

export async function syncProposalTasks(projectId, branch) {
  const [proposals, audits] = await Promise.all([
    ChangeProposal.find({ projectId }),
    QualityAudit.find({ projectId }),
  ]);
  const auditById = new Map(audits.map((audit) => [audit._id, audit]));
  const pendingByAudit = new Map();
  for (const proposal of proposals) {
    if (proposal.status === "PENDING") {
      pendingByAudit.set(proposal.auditId, (pendingByAudit.get(proposal.auditId) || 0) + 1);
    }
  }
  for (const proposal of proposals) {
    const summary = changesFor(proposal, auditById.get(proposal.auditId), pendingByAudit);
    const current = await Task.findOne({ proposalId: proposal._id });
    if (current) {
      current.branch = proposal.workBranch;
      current.changesSummary = summary;
      if (current.proposalStatus !== proposal.status) {
        current.stage = STAGE[proposal.status];
        current.status = STATUS[proposal.status];
        current.proposalStatus = proposal.status;
        current.assignee = proposal.status === "PENDING" ? "DESARROLLADOR" : "QA";
      }
      current.updatedAt = new Date();
      await current.save();
      continue;
    }
    const now = proposal.createdAt;
    await Task.create({
      _id: crypto.randomUUID(),
      code: await nextCode(projectId),
      projectId,
      proposalId: proposal._id,
      proposalStatus: proposal.status,
      title: proposal.title,
      description: proposal.description,
      stage: STAGE[proposal.status],
      status: STATUS[proposal.status],
      agents: ["ANALISTA", "DESARROLLADOR", "QA"],
      assignee: proposal.status === "PENDING" ? "DESARROLLADOR" : "QA",
      requireApproval: true,
      iteration: "1 de 3",
      branch: proposal.workBranch || branch,
      handoffs: [{
        agent: "DESARROLLADOR",
        summary: proposal.title,
        timestamp: now,
      }],
      artifacts: [proposal.path],
      changesSummary: summary,
      paused: false,
      createdBy: "proposal",
      createdByName: "Propuesta",
      createdAt: now,
      updatedAt: now,
    });
  }
}

export async function nextCode(projectId) {
  const count = await Task.countDocuments({ projectId });
  return `#${count + 1}`;
}

function changesFor(proposal, audit, pendingByAudit) {
  const diff = diffStats(proposal.patch);
  const qaTotal = audit ? audit.highCount + audit.mediumCount + audit.lowCount : 0;
  const pending = pendingByAudit.get(proposal.auditId) || 0;
  return {
    files: 1,
    additions: diff.additions,
    deletions: diff.deletions,
    qaPassed: Math.max(0, qaTotal - pending),
    qaTotal,
  };
}

function diffStats(patch) {
  let additions = 0;
  let deletions = 0;
  for (const line of String(patch || "").split("\n")) {
    if (line.startsWith("+++") || line.startsWith("---")) {
      continue;
    }
    if (line.startsWith("+")) {
      additions += 1;
    } else if (line.startsWith("-")) {
      deletions += 1;
    }
  }
  return { additions, deletions };
}
