/**
 * Rutas HTTP de configuración de agentes.
 * Leer está abierto a cualquier usuario con sesión. Guardar comprueba el rol de administrador en el service.
 *
 * @param {object} agents Agent service creado con la aplicación.
 * @returns {import("express").Router} Router montado en /api/agents.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function agentRouter(agents) {
  const router = Router();

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await agents.read());
  }));

  router.put("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await agents.save(req.user, req.body, clientAddress(req)));
  }));

  return router;
}
