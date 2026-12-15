/**
 * One chat thread inside a project. The id is ses_ plus a UUID.
 * projectId stores the same string id as Project, so the link matches the rest of the API.
 * The first thread is created when the project or its first scan appears.
 * Later threads keep their own messages and their own title.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { HttpError } from "../errors.js";
import { recordAudit } from "../audit/auditService.js";

const chatSessionSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    userId: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "chat_sessions", versionKey: false },
);

export const ChatSession = mongoose.models.ChatSession || mongoose.model("ChatSession", chatSessionSchema);

const TITLE_LIMIT = 120;

/**
 * @returns {import("../errors.js").HttpError} Missing chat thread.
 */
export function sessionNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos esa sesión.", "session_not_found");
}

/**
 * Returns the earliest thread, or creates "Escaneo inicial - nombre".
 * @param {object} project Project document or public project.
 * @param {string} userId Person who opened the thread.
 * @returns {Promise<object>} Stored session.
 */
export async function ensureInitialSession(project, userId) {
  const projectId = project._id || project.id;
  const found = await ChatSession.findOne({ projectId }).sort({ createdAt: 1 });
  if (found) {
    return found;
  }
  const now = new Date();
  const session = await ChatSession.create({
    _id: `ses_${crypto.randomUUID()}`,
    projectId,
    title: `Escaneo inicial - ${project.name}`.slice(0, TITLE_LIMIT),
    userId,
    createdAt: now,
    updatedAt: now,
  });
  await recordAudit(userId, "SESSION_CREATED", "chat", session._id, session.title, null);
  return session;
}

/**
 * @param {object} project Project that owns the thread.
 * @param {string} userId Signed-in user.
 * @param {string} [requestedId] Thread chosen by the client.
 * @returns {Promise<object|null>} The thread, or null when the id is not in the project.
 */
export async function requireSession(project, userId, requestedId) {
  const projectId = project._id || project.id;
  if (!requestedId) {
    return ensureInitialSession(project, userId);
  }
  return ChatSession.findOne({ _id: requestedId, projectId });
}

/**
 * Uses the requested thread when it belongs to the project.
 * A stale id from another project falls back to the initial thread.
 * @param {object} project Project that receives the message.
 * @param {string} userId Signed-in user.
 * @param {string} [requestedId] Thread id from the client.
 * @returns {Promise<object>} Session that should store the message.
 */
export async function openSession(project, userId, requestedId) {
  const found = await requireSession(project, userId, requestedId);
  return found || ensureInitialSession(project, userId);
}

/**
 * @param {string} sessionId Thread that just received a message.
 * @returns {Promise<void>} Resolves after updatedAt changes.
 */
export async function touchSession(sessionId) {
  await ChatSession.updateOne({ _id: sessionId }, { $set: { updatedAt: new Date() } });
}
