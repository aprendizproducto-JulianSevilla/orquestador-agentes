/**
 * Stores chat messages for a project and asks the language model for a reply.
 * A message is accepted only after a completed scan and only from a member or an administrator.
 * Citations are kept when the path was part of that scan and the line is 1.
 * The user message and the assistant reply are stored as separate documents.
 * @param {{ llm?: { complete: Function } }} [options] Model adapter. Tests pass their own.
 * @returns {object} list, post, discardProject, and countByAgent.
 * post records CHAT_MESSAGE and returns the assistant message.
 * discardProject removes every message when the project is deleted.
 * The history sent to the model is limited to the latest messages.
 * Validation rejects an unknown agent and a message that is empty or too long.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { recordAudit } from "../audit/auditService.js";
import { chatNotReady, forbidden, projectNotFound, validationError } from "../errors.js";
import { canUseChat } from "../users/authorization.js";
import { Project } from "../projects/projectModel.js";
import { Scan } from "../scans/scanModel.js";
import { complete as mockComplete } from "./mockLlm.js";

const citationSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    line: { type: Number, required: true },
  },
  { _id: false },
);

const chatSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    role: { type: String, required: true, enum: ["USER", "ASSISTANT"] },
    agent: { type: String, required: true, enum: ["ANALYST", "DEVELOPER", "QA"] },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    authorId: { type: String },
    createdAt: { type: Date, required: true },
  },
  { collection: "chat_messages", versionKey: false },
);

export const ChatMessage = mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatSchema);

const AGENTS = new Set(["ANALYST", "DEVELOPER", "QA"]);
const HISTORY_LIMIT = 10;

export function createChatService({ llm = { complete: mockComplete } } = {}) {
  return {
    async list(projectId) {
      if (!(await Project.exists({ _id: projectId }))) {
        throw projectNotFound();
      }
      const messages = await ChatMessage.find({ projectId }).sort({ createdAt: 1 });
      return messages.map(toMessage);
    },

    async post(user, projectId, body, ipAddress) {
      requireWriter(user);
      const errors = validatePost(body);
      if (errors.length > 0) {
        throw validationError(errors);
      }
      if (!(await Project.exists({ _id: projectId }))) {
        throw projectNotFound();
      }
      const scan = await Scan.findOne({ projectId, status: "COMPLETED" }).sort({ startedAt: -1 });
      if (!scan) {
        throw chatNotReady();
      }
      const prior = await ChatMessage.find({ projectId }).sort({ createdAt: 1 });
      const now = new Date();
      await ChatMessage.create({
        _id: crypto.randomUUID(),
        projectId,
        role: "USER",
        agent: body.agent,
        content: body.message.trim(),
        citations: [],
        authorId: user.id,
        createdAt: now,
      });
      const reply = await llm.complete({
        agent: body.agent,
        message: body.message.trim(),
        paths: scan.paths ?? [],
        history: recentHistory(prior),
      });
      const assistant = await ChatMessage.create({
        _id: crypto.randomUUID(),
        projectId,
        role: "ASSISTANT",
        agent: body.agent,
        content: reply.content,
        citations: acceptedCitations(scan.paths ?? [], reply.citations),
        createdAt: new Date(now.getTime() + 1),
      });
      await recordAudit(user.id, "CHAT_MESSAGE", "chat", projectId, `agent=${body.agent}`, ipAddress);
      return toMessage(assistant);
    },

    async discardProject(projectId) {
      await ChatMessage.deleteMany({ projectId });
    },

    async countByAgent(projectId, agent) {
      return ChatMessage.countDocuments({ projectId, agent });
    },
  };
}

function toMessage(message) {
  return {
    id: message._id,
    projectId: message.projectId,
    role: message.role,
    agent: message.agent,
    content: message.content,
    citations: (message.citations ?? []).map((citation) => ({ path: citation.path, line: citation.line })),
    createdAt: message.createdAt.toISOString(),
  };
}

function recentHistory(prior) {
  return prior.slice(Math.max(0, prior.length - HISTORY_LIMIT)).map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

function acceptedCitations(paths, citations) {
  const allowed = new Set(paths);
  if (!citations || citations.length === 0) {
    return [];
  }
  const accepted = [];
  for (const citation of citations) {
    if (citation?.path && allowed.has(citation.path) && citation.line === 1) {
      accepted.push({ path: citation.path, line: 1 });
    }
  }
  return accepted;
}

function validatePost(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [{ field: "agent", message: "Elige un agente." }];
  }
  const errors = [];
  if (!AGENTS.has(body.agent)) {
    errors.push({ field: "agent", message: "Elige un agente." });
  }
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    errors.push({ field: "message", message: "Escribe un mensaje." });
  } else if (message.length > 4000) {
    errors.push({ field: "message", message: "El mensaje es demasiado largo." });
  }
  return errors;
}

function requireWriter(user) {
  if (!user || !canUseChat(user.role)) {
    throw forbidden();
  }
}
