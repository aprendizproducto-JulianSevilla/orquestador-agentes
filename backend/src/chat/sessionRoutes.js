/**
 * Rutas HTTP de los hilos de chat independientes de un proyecto.
 * El listado ordena por actividad reciente; los mensajes del hilo van en orden cronológico.
 * Crear, renombrar y borrar exigen rol MEMBER o ADMIN y la cabecera CSRF.
 * @returns {import('express').Router} Router montado bajo el proyecto.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";
import { createSessionService } from "./sessionService.js";

export function sessionRouter() {
  const sessions = createSessionService();
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await sessions.list(req.user, req.params.projectId));
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const session = await sessions.create(req.user, req.params.projectId, req.body, clientAddress(req));
    sendJson(res, 201, session);
  }));

  router.get("/:sessionId/messages", asyncHandler(async (req, res) => {
    const messages = await sessions.messages(req.user, req.params.projectId, req.params.sessionId);
    sendJson(res, 200, messages);
  }));

  router.put("/:sessionId", asyncHandler(async (req, res) => {
    const session = await sessions.rename(
      req.user,
      req.params.projectId,
      req.params.sessionId,
      req.body,
      clientAddress(req),
    );
    sendJson(res, 200, session);
  }));

  router.delete("/:sessionId", asyncHandler(async (req, res) => {
    await sessions.remove(req.user, req.params.projectId, req.params.sessionId, clientAddress(req));
    res.status(204).end();
  }));

  return router;
}
