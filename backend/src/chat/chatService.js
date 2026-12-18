/**
 * Almacena mensajes de chat de un proyecto y pide una respuesta al modelo de lenguaje.
 * Un mensaje solo se acepta tras un escaneo completado y solo de un miembro o un administrador.
 * Las citas se conservan cuando la ruta formó parte de ese escaneo y la línea es 1.
 * El mensaje del usuario y la respuesta del asistente se guardan como documentos separados.
 * @param {{ llm?: { complete: Function } }} [options] Adaptador del modelo. Las pruebas pasan el suyo.
 * @returns {object} list, post, clearHistory, discardProject y countByAgent.
 * post registra CHAT_MESSAGE y devuelve el mensaje del asistente.
 * clearHistory elimina el hilo para quien escribe y registra CHAT_CLEARED.
 * discardProject borra todos los mensajes cuando se elimina el proyecto.
 * El historial enviado al modelo se limita a los mensajes más recientes.
 * La validación rechaza un agente desconocido y un mensaje vacío o demasiado largo.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { recordAudit } from "../audit/auditService.js";
import { chatNotReady, forbidden, projectNotFound, validationError } from "../errors.js";
import { canUseChat } from "../users/authorization.js";
import { Project } from "../projects/projectModel.js";
import { QualityAudit } from "../quality/qualityService.js";
import { Scan } from "../scans/scanModel.js";
import { complete as mockComplete } from "./mockLlm.js";
import { ChatSession, requireSession, sessionNotFound, touchSession } from "./chatSessionModel.js";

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
    sessionId: { type: String, required: true, index: true },
    role: { type: String, required: true, enum: ["USER", "ASSISTANT"] },
    agent: { type: String, required: true, enum: ["ANALYST", "COORDINATOR", "DEVELOPER", "QA"] },
    content: { type: String, required: true },
    citations: { type: [citationSchema], default: [] },
    authorId: { type: String },
    createdAt: { type: Date, required: true },
  },
  { collection: "chat_messages", versionKey: false },
);

export const ChatMessage = mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatSchema);

const AGENTS = new Set(["ANALYST", "COORDINATOR", "DEVELOPER", "QA"]);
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
      const project = await Project.findById(projectId);
      if (!project) {
        throw projectNotFound();
      }
      const session = await requireSession(project, user.id, body.sessionId);
      if (!session) {
        throw sessionNotFound();
      }
      const scan = await Scan.findOne({ projectId, status: "COMPLETED" }).sort({ startedAt: -1 });
      if (!scan) {
        throw chatNotReady();
      }
      const prior = await ChatMessage.find({ projectId, sessionId: session._id }).sort({ createdAt: 1 });
      const now = new Date();
      await ChatMessage.create({
        _id: crypto.randomUUID(),
        projectId,
        sessionId: session._id,
        role: "USER",
        agent: body.agent,
        content: body.message.trim(),
        citations: [],
        authorId: user.id,
        createdAt: now,
      });
      const audit = await QualityAudit.findOne({ projectId }).sort({ createdAt: -1 });
      const reply = await llm.complete({
        agent: body.agent,
        message: body.message.trim(),
        paths: scan.paths ?? [],
        history: recentHistory(prior),
        score: typeof audit?.score === "number" ? audit.score : undefined,
      });
      const assistant = await ChatMessage.create({
        _id: crypto.randomUUID(),
        projectId,
        sessionId: session._id,
        role: "ASSISTANT",
        agent: body.agent,
        content: reply.content,
        citations: acceptedCitations(scan.paths ?? [], reply.citations),
        createdAt: new Date(now.getTime() + 1),
      });
      await touchSession(session._id);
      await recordAudit(user.id, "CHAT_MESSAGE", "chat", projectId, `agent=${body.agent}`, ipAddress);
      return toMessage(assistant);
    },

    /**
     * Elimina todos los mensajes. El proyecto y sus escaneos permanecen.
     * @param {object} user Miembro o administrador con sesión iniciada.
     * @param {string} projectId Proyecto cuyo hilo se limpia.
     * @param {string|null} ipAddress Dirección del cliente guardada en el evento de auditoría.
     * @returns {Promise<void>} Se resuelve cuando ya no quedan mensajes.
     */
    async clearHistory(user, projectId, ipAddress, sessionId) {
      requireWriter(user);
      if (!(await Project.exists({ _id: projectId }))) {
        throw projectNotFound();
      }
      const scoped = typeof sessionId === "string" ? sessionId.trim() : "";
      if (scoped) {
        if (!(await ChatSession.exists({ _id: scoped, projectId }))) {
          throw sessionNotFound();
        }
        await ChatMessage.deleteMany({ projectId, sessionId: scoped });
      } else {
        await ChatMessage.deleteMany({ projectId });
      }
      await recordAudit(user.id, "CHAT_CLEARED", "chat", projectId, scoped || "messages", ipAddress);
    },

    async discardProject(projectId) {
      await ChatMessage.deleteMany({ projectId });
      await ChatSession.deleteMany({ projectId });
    },

    async countByAgent(projectId, agent) {
      return ChatMessage.countDocuments({ projectId, agent });
    },
  };
}

export function toMessage(message) {
  return {
    id: message._id,
    projectId: message.projectId,
    sessionId: message.sessionId,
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
