/**
 * Lista, abre, renombra y elimina los hilos de chat de un proyecto.
 * Un usuario READER no puede usar estas acciones. Los mensajes pertenecen a su hilo.
 * Borrar un hilo elimina sus mensajes; el proyecto y los escaneos no se tocan.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { forbidden, projectNotFound, validationError } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { canUseChat } from "../users/authorization.js";
import { ChatMessage, toMessage } from "./chatService.js";
import { ChatSession, sessionNotFound } from "./chatSessionModel.js";

const TITLE_LIMIT = 120;

/**
 * @returns {object} list, create, rename, remove, and messages.
 */
export function createSessionService() {
  return {
    async list(user, projectId) {
      requireWriter(user);
      await requireProject(projectId);
      const sessions = await ChatSession.find({ projectId }).sort({ updatedAt: -1 });
      return sessions.map(toSession);
    },

    async create(user, projectId, body, ipAddress) {
      requireWriter(user);
      await requireProject(projectId);
      const title = readTitle(body?.title, false) || "Nueva auditoría";
      const now = new Date();
      const session = await ChatSession.create({
        _id: `ses_${crypto.randomUUID()}`,
        projectId,
        title,
        userId: user.id,
        createdAt: now,
        updatedAt: now,
      });
      await recordAudit(user.id, "SESSION_CREATED", "chat", session._id, title, ipAddress);
      return toSession(session);
    },

    async rename(user, projectId, sessionId, body, ipAddress) {
      requireWriter(user);
      await requireProject(projectId);
      const title = readTitle(body?.title, true);
      const session = await ChatSession.findOneAndUpdate(
        { _id: sessionId, projectId },
        { $set: { title, updatedAt: new Date() } },
        { new: true },
      );
      if (!session) {
        throw sessionNotFound();
      }
      await recordAudit(user.id, "SESSION_RENAMED", "chat", session._id, title, ipAddress);
      return toSession(session);
    },

    async remove(user, projectId, sessionId, ipAddress) {
      requireWriter(user);
      await requireProject(projectId);
      const session = await ChatSession.findOneAndDelete({ _id: sessionId, projectId });
      if (!session) {
        throw sessionNotFound();
      }
      await ChatMessage.deleteMany({ projectId, sessionId });
      await recordAudit(user.id, "SESSION_DELETED", "chat", sessionId, session.title, ipAddress);
    },

    async messages(user, projectId, sessionId) {
      requireWriter(user);
      await requireProject(projectId);
      if (!(await ChatSession.exists({ _id: sessionId, projectId }))) {
        throw sessionNotFound();
      }
      const messages = await ChatMessage.find({ projectId, sessionId }).sort({ createdAt: 1 });
      return messages.map(toMessage);
    },
  };
}

function toSession(session) {
  return {
    id: session._id,
    projectId: session.projectId,
    title: session.title,
    userId: session.userId,
    createdAt: session.createdAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
  };
}

function readTitle(value, required) {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title) {
    if (required) {
      throw validationError([{ field: "title", message: "Escribe un título." }]);
    }
    return "";
  }
  if (title.length > TITLE_LIMIT) {
    throw validationError([{ field: "title", message: "El título es demasiado largo." }]);
  }
  return title;
}

async function requireProject(projectId) {
  if (!(await Project.exists({ _id: projectId }))) {
    throw projectNotFound();
  }
}

function requireWriter(user) {
  if (!user || !canUseChat(user.role)) {
    throw forbidden();
  }
}
