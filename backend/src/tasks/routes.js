/**
 * HTTP routes for the pipeline board.
 * Listing is open to any signed-in person. Creating and moving a task checks the role in the service.
 *
 * @param {object} tasks Task service created with the application.
 * @returns {import("express").Router} Router mounted at /api/tasks.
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
