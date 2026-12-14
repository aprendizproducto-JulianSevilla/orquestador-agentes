/**
 * Links each change proposal to one pipeline task.
 * Stage, status, and the diff summary are taken from the proposal and its patch.
 * QA counts use the audit findings and the proposals that are still pending.
 * A proposal that already has a task is updated in place. Handoffs already stored stay.
 *
 * @param {string} projectId Active project.
 * @param {string} branch Base branch of that project.
 * @returns {Promise<void>} Resolves when every proposal has a task.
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
