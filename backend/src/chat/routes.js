/**
 * Rutas HTTP para listar, publicar y vaciar mensajes de chat de un proyecto.
 * Tras un escaneo terminado, briefing escribe las respuestas de cada rol.
 * DELETE borra el hilo y deja intactos el proyecto y sus escaneos.
 * @param {object} chat Servicio de chat creado con la aplicación.
 * @param {object} intake Intake que arma el briefing a partir del escaneo.
 * @returns {import('express').Router} Router montado bajo el proyecto.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function chatRouter(chat, intake) {
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await chat.list(req.params.projectId));
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const message = await chat.post(req.user, req.params.projectId, req.body, clientAddress(req));
    sendJson(res, 201, message);
  }));

  router.post("/briefing", asyncHandler(async (req, res) => {
    const messages = await intake.briefing(req.user, req.params.projectId, req.body?.sessionId);
    sendJson(res, 201, messages);
  }));

  router.delete("/", asyncHandler(async (req, res) => {
    await chat.clearHistory(req.user, req.params.projectId, clientAddress(req), req.query.sessionId);
    res.status(204).end();
  }));

  return router;
}
