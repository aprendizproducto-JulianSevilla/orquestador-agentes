/**
 * Ruta HTTP de la pantalla de registros.
 * Cualquier usuario con sesión puede filtrar los eventos de audit almacenados. La consulta no escribe.
 *
 * @returns {import("express").Router} Router montado en /api/audit.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { queryAuditLog } from "./auditLog.js";

export function auditRouter() {
  const router = Router();
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await queryAuditLog({
      agent: req.query.agent,
      level: req.query.level,
      q: req.query.q,
    }));
  }));
  return router;
}
