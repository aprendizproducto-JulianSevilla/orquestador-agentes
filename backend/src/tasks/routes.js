/**
 * Rutas HTTP del tablero del pipeline.
 * Listar está abierto a cualquier usuario con sesión. Crear y mover comprueban el rol en el service.
 *
 * @param {object} tasks Task service creado con la aplicación.
 * @returns {import("express").Router} Router montado en /api/tasks.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function taskRouter(tasks) {
  const router = Router();

  router.get("/", asyncHandler(async (req, res) => {
    const board = await tasks.list();
    sendJson(res, 200, {
      project: board?.project ?? null,
      tasks: Array.isArray(board?.tasks) ? board.tasks : [],
    });
  }));

  router.post("/", asyncHandler(async (req, res) => {
    sendJson(res, 201, await tasks.create(req.user, req.body, clientAddress(req)));
  }));

  router.patch("/:taskId/action", asyncHandler(async (req, res) => {
    sendJson(res, 200, await tasks.act(req.user, req.params.taskId, req.body, clientAddress(req)));
  }));

  return router;
}
