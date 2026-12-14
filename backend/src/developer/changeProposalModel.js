/**
 * Mongoose model for a change proposal generated from a quality finding.
 * The unique key is the project, the audit, the path, and the kind.
 * toProposal returns the API shape and leaves out who decided or applied it.
 * @param {object} proposal Stored document.
 * @returns {object} Proposal fields the client is allowed to see.
 */
import mongoose from "mongoose";

const changeProposalSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    auditId: { type: String, required: true },
    path: { type: String, required: true },
    kind: { type: String, required: true },
    severity: { type: String, required: true, enum: ["HIGH", "MEDIUM", "LOW"] },
    title: { type: String, required: true },
    description: { type: String, required: true },
    patch: { type: String, required: true },
    status: {
      type: String,
      required: true,
      enum: ["PENDING", "APPROVED", "REJECTED", "APPLIED"],
    },
    workBranch: { type: String, required: true },
    decidedBy: { type: String },
    decidedAt: { type: Date },
    appliedBy: { type: String },
    appliedAt: { type: Date },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "change_proposals", versionKey: false },
);

changeProposalSchema.index({ projectId: 1, auditId: 1, path: 1, kind: 1 }, { unique: true });

export const ChangeProposal = mongoose.models.ChangeProposal || mongoose.model("ChangeProposal", changeProposalSchema);

export function toProposal(proposal) {
  return {
    id: proposal._id,
    projectId: proposal.projectId,
    auditId: proposal.auditId,
    path: proposal.path,
    severity: proposal.severity,
    kind: proposal.kind,
    title: proposal.title,
    description: proposal.description,
    patch: proposal.patch,
    status: proposal.status,
    workBranch: proposal.workBranch,
    createdAt: proposal.createdAt.toISOString(),
    updatedAt: proposal.updatedAt.toISOString(),
  };
}
