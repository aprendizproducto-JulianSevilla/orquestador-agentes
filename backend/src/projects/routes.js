/**
 * HTTP routes that list, connect, and delete projects.
 * @param {object} projects Project service created with the application.
 * @returns {import('express').Router} Router mounted at /api/projects.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function projectRouter(projects) {
  const router = Router();

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await projects.list());
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const project = await projects.connect(req.user, req.body, clientAddress(req));
    sendJson(res, 201, project);
  }));

  router.delete("/:id", asyncHandler(async (req, res) => {
    await projects.delete(req.user, req.params.id, clientAddress(req));
    res.status(204).send();
  }));

  return router;
}
