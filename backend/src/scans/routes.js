/**
 * HTTP routes that start a scan, read the latest one, list history, and stream events.
 * @param {object} scans Scan service created with the application.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";
import { ensureInitialSession } from "../chat/chatSessionModel.js";
import { Project } from "../projects/projectModel.js";

export function scanRouter(scans) {
  const router = Router({ mergeParams: true });

  router.post("/", asyncHandler(async (req, res) => {
    const scan = await scans.start(req.user, req.params.projectId, clientAddress(req));
    const project = await Project.findById(req.params.projectId);
    if (project) {
      await ensureInitialSession(project, req.user.id);
    }
    sendJson(res, 202, scan);
  }));

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await scans.history(req.params.projectId));
  }));

  router.get("/latest", asyncHandler(async (req, res) => {
    sendJson(res, 200, await scans.latest(req.params.projectId));
  }));

  router.get("/:scanId/events", asyncHandler(async (req, res) => {
    await scans.events(req.params.projectId, req.params.scanId, res);
  }));

  return router;
}
