/**
 * HTTP route that returns the latest quality audit for a project.
 * @param {object} quality Quality service created with the application.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";

export function qualityRouter(quality) {
  const router = Router({ mergeParams: true });
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await quality.latest(req.params.projectId));
  }));
  return router;
}
