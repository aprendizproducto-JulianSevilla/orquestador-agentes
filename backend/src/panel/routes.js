/**
 * Ruta HTTP del resumen del panel principal.
 * Cualquier usuario con sesión puede leerlo. El middleware de sesión ya exige un usuario.
 *
 * @param {object} [panel] Panel service. Las pruebas pueden pasar un suplente.
 * @returns {import("express").Router} Router montado en /api/panel.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createPanelService } from "./panelService.js";

export function panelRouter(panel = createPanelService()) {
  const router = Router();
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await panel.summary());
  }));
  return router;
}
