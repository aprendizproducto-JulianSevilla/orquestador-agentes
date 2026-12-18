/**
 * Convierte el último quality audit en propuestas y aplica una aprobada.
 * Generar dos veces para el mismo hallazgo no crea una segunda propuesta.
 * Un reader no puede generate, decide ni apply. Un member o un administrador sí.
 * Sin token almacenado la propuesta se marca applied y no se hace push.
 * Con token, solo se publica la work branch y se elimina el clone temporal.
 * workBranchName usa fix/qa- y recurre a agent/dev- cuando ese nombre no es seguro.
 * @param {string} proposalId Id de la propuesta, usado como sufijo de la rama.
 * @param {string} baseBranch Rama configurada en el proyecto.
 * @returns {string} Nombre de rama que no es main ni la base branch.
 * decide acepta APPROVED o REJECTED y solo desde PENDING.
 * apply acepta solo APPROVED y registra la work branch en el evento de audit.
 * discardProject elimina todas las propuestas al borrar el proyecto.
 * Se inyectan el publisher y el cipher para que las pruebas no llamen a GitHub.
 * Un token ilegible se convierte en un conflict que el cliente puede mostrar.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { recordAudit } from "../audit/auditService.js";
import {
  CloneFailedError,
  TokenUnreadableError,
  branchPublishFailed,
  forbidden,
  invalidProposalTransition,
  projectNotFound,
  proposalNotFound,
  qualityAuditRequired,
  tokenUnreadable,
  validationError,
} from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { QualityAudit } from "../quality/qualityService.js";
import { canApproveChanges } from "../users/authorization.js";
import { assertSafeWorkBranch, publishProposalBranch } from "./branchPublisher.js";
import { ChangeProposal, toProposal } from "./changeProposalModel.js";
import { buildProposalContent } from "./patches.js";

export function workBranchName(proposalId, baseBranch) {
  const compact = String(proposalId).replace(/-/g, "");
  const primary = `fix/qa-${compact.slice(0, 12)}`;
  try {
    assertSafeWorkBranch(primary, baseBranch);
    return primary;
  } catch (error) {
    if (error?.code !== "unsafe_branch") {
      throw error;
    }
    const fallback = `agent/dev-${compact.slice(0, 12)}`;
    assertSafeWorkBranch(fallback, baseBranch);
    return fallback;
  }
}

export function createDeveloperService({ cipher, publisher = publishProposalBranch }) {
  return {
    async list(projectId) {
      await requireProject(projectId);
      return readAll(projectId);
    },

    async generate(user, projectId, ipAddress) {
      requireApprover(user);
      const project = await requireProject(projectId);
      const audit = await QualityAudit.findOne({ projectId }).sort({ createdAt: -1 });
      if (!audit) {
        throw qualityAuditRequired();
      }
      let created = 0;
      for (const finding of audit.findings) {
        const content = buildProposalContent(finding);
        if (!content) {
          continue;
        }
        const exists = await ChangeProposal.exists({
          projectId,
          auditId: audit._id,
          path: finding.path,
          kind: finding.kind,
        });
        if (exists) {
          continue;
        }
        const id = crypto.randomUUID();
        const now = new Date(Date.now() + created);
        try {
          await ChangeProposal.create({
            _id: id,
            projectId,
            auditId: audit._id,
            path: finding.path,
            kind: finding.kind,
            severity: finding.severity,
            title: content.title,
            description: content.description,
            patch: content.patch,
            status: "PENDING",
            workBranch: workBranchName(id, project.branch),
            createdAt: now,
            updatedAt: now,
          });
          created += 1;
        } catch (error) {
          if (error?.code !== 11000) {
            throw error;
          }
        }
      }
      if (created > 0) {
        await recordAudit(user.id, "PROPOSALS_GENERATED", "proposal", projectId, `count=${created}`, ipAddress);
      }
      return { created: created > 0, proposals: await readAll(projectId) };
    },

    async decide(user, projectId, proposalId, body, ipAddress) {
      requireApprover(user);
      await requireProject(projectId);
      const errors = validateDecision(body);
      if (errors.length > 0) {
        throw validationError(errors);
      }
      const proposal = await ChangeProposal.findOne({ _id: proposalId, projectId });
      if (!proposal) {
        throw proposalNotFound();
      }
      if (proposal.status !== "PENDING") {
        throw invalidProposalTransition();
      }
      const now = new Date();
      const updated = await ChangeProposal.findOneAndUpdate(
        { _id: proposalId, projectId, status: "PENDING" },
        {
          $set: {
            status: body.status,
            decidedBy: user.id,
            decidedAt: now,
            updatedAt: now,
          },
        },
        { new: true },
      );
      if (!updated) {
        throw invalidProposalTransition();
      }
      const action = body.status === "APPROVED" ? "PROPOSAL_APPROVED" : "PROPOSAL_REJECTED";
      await recordAudit(user.id, action, "proposal", proposalId, `status=${body.status}`, ipAddress);
      return toProposal(updated);
    },

    async apply(user, projectId, proposalId, ipAddress) {
      requireApprover(user);
      const project = await requireProject(projectId);
      const proposal = await ChangeProposal.findOne({ _id: proposalId, projectId });
      if (!proposal) {
        throw proposalNotFound();
      }
      if (proposal.status !== "APPROVED") {
        throw invalidProposalTransition();
      }
      assertSafeWorkBranch(proposal.workBranch, project.branch);
      if (project.tokenCiphertext) {
        const token = openToken(cipher, project);
        await publishBranch(publisher, {
          repositoryUrl: project.repositoryUrl,
          baseBranch: project.branch,
          workBranch: proposal.workBranch,
          token,
          proposal: toProposal(proposal),
        });
      }
      const now = new Date();
      const updated = await ChangeProposal.findOneAndUpdate(
        { _id: proposalId, projectId, status: "APPROVED" },
        {
          $set: {
            status: "APPLIED",
            appliedBy: user.id,
            appliedAt: now,
            updatedAt: now,
          },
        },
        { new: true },
      );
      if (!updated) {
        throw invalidProposalTransition();
      }
      await recordAudit(user.id, "PROPOSAL_APPLIED", "proposal", proposalId, `branch=${updated.workBranch}`, ipAddress);
      return toProposal(updated);
    },

    async discardProject(projectId) {
      await ChangeProposal.deleteMany({ projectId });
    },
  };
}

function openToken(cipher, project) {
  try {
    return cipher.open(project._id, project.tokenIv, project.tokenCiphertext);
  } catch (error) {
    if (error instanceof TokenUnreadableError) {
      throw tokenUnreadable();
    }
    throw error;
  }
}

async function publishBranch(publisher, input) {
  assertSafeWorkBranch(input.workBranch, input.baseBranch);
  let workspace = null;
  try {
    workspace = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-dev-"));
    await publisher({ ...input, directory: workspace });
  } catch (error) {
    if (error instanceof CloneFailedError) {
      throw branchPublishFailed(error.code);
    }
    throw error;
  } finally {
    if (workspace) {
      await fs.rm(workspace, { recursive: true, force: true });
    }
  }
}

async function requireProject(projectId) {
  const project = await Project.findById(projectId);
  if (!project) {
    throw projectNotFound();
  }
  return project;
}

async function readAll(projectId) {
  const rows = await ChangeProposal.find({ projectId }).sort({ createdAt: -1, _id: -1 });
  return rows.map(toProposal);
}

function validateDecision(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [{ field: "status", message: "Elige aprobar o rechazar." }];
  }
  if (body.status !== "APPROVED" && body.status !== "REJECTED") {
    return [{ field: "status", message: "Elige aprobar o rechazar." }];
  }
  return [];
}

function requireApprover(user) {
  if (!user || !canApproveChanges(user.role)) {
    throw forbidden();
  }
}
