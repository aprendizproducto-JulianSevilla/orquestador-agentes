/**
 * Un hilo de chat dentro de un proyecto. El id es ses_ más un UUID.
 * projectId guarda el mismo id en cadena que Project, para que el vínculo coincida con el resto de la API.
 * El primer hilo se crea cuando aparece el proyecto o su primer escaneo.
 * Los hilos posteriores conservan sus propios mensajes y su propio título.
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
 * @returns {import("../errors.js").HttpError} Hilo de chat inexistente.
 */
export function sessionNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos esa sesión.", "session_not_found");
}

/**
 * Devuelve el hilo más antiguo o crea «Escaneo inicial - nombre».
 * @param {object} project Documento de proyecto o proyecto público.
 * @param {string} userId Persona que abrió el hilo.
 * @returns {Promise<object>} Sesión almacenada.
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
 * @param {object} project Proyecto dueño del hilo.
 * @param {string} userId Usuario con sesión iniciada.
 * @param {string} [requestedId] Hilo elegido por el cliente.
 * @returns {Promise<object|null>} El hilo, o null cuando el id no pertenece al proyecto.
 */
export async function requireSession(project, userId, requestedId) {
  const projectId = project._id || project.id;
  if (!requestedId) {
    return ensureInitialSession(project, userId);
  }
  return ChatSession.findOne({ _id: requestedId, projectId });
}

/**
 * Usa el hilo solicitado cuando pertenece al proyecto.
 * Un id obsoleto de otro proyecto recurre al hilo inicial.
 * @param {object} project Proyecto que recibe el mensaje.
 * @param {string} userId Usuario con sesión iniciada.
 * @param {string} [requestedId] Id del hilo enviado por el cliente.
 * @returns {Promise<object>} Sesión que debe almacenar el mensaje.
 */
export async function openSession(project, userId, requestedId) {
  const found = await requireSession(project, userId, requestedId);
  return found || ensureInitialSession(project, userId);
}

/**
 * @param {string} sessionId Hilo que acaba de recibir un mensaje.
 * @returns {Promise<void>} Se resuelve tras cambiar updatedAt.
 */
export async function touchSession(sessionId) {
  await ChatSession.updateOne({ _id: sessionId }, { $set: { updatedAt: new Date() } });
}
