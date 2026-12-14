/**
 * Writes one audit event for a relevant action.
 * A detail longer than 80 characters is replaced so secrets are not stored.
 * @param {string|null} actorId User who performed the action, when known.
 * @param {string} action Stable action name such as PROJECT_CREATED.
 * @returns {Promise<void>} Resolves after the event is stored.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";

const auditSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    actorId: { type: String },
    action: { type: String, required: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    detail: { type: String },
    ipAddress: { type: String },
    createdAt: { type: Date, required: true },
  },
  { collection: "audit_events", versionKey: false },
);

export const AuditEvent = mongoose.models.AuditEvent || mongoose.model("AuditEvent", auditSchema);

const MAX_DETAIL_LENGTH = 80;

export async function recordAudit(actorId, action, resourceType, resourceId, detail, ipAddress) {
  await AuditEvent.create({
    _id: crypto.randomUUID(),
    actorId: actorId || undefined,
    action,
    resourceType,
    resourceId: resourceId || undefined,
    detail: safeDetail(detail),
    ipAddress: ipAddress || undefined,
    createdAt: new Date(),
  });
}

function safeDetail(detail) {
  if (detail == null || String(detail).trim() === "") {
    return undefined;
  }
  const trimmed = String(detail).trim();
  if (trimmed.length > MAX_DETAIL_LENGTH) {
    console.warn(`Dropped an audit detail because it was longer than ${MAX_DETAIL_LENGTH} characters`);
    return "rejected_detail";
  }
  return trimmed;
}
