/**
 * Entrada HTTP para un comando de chat que aún puede no tener proyecto.
 * El cuerpo lleva el agente seleccionado y el mensaje.
 * @param {object} intake Intake de chat creado con el servicio de escaneo.
 * @returns {import('express').Router} Router montado en /api/chat.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function intakeRouter(intake) {
  const router = Router();

  router.post("/", asyncHandler(async (req, res) => {
    const result = await intake.command(req.user, req.body, clientAddress(req));
    sendJson(res, 201, result);
  }));

  return router;
}
