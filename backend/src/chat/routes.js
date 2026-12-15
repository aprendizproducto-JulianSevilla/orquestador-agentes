/**
 * HTTP routes that list, post, and clear chat messages for one project.
 * Briefing writes the role replies after a scan finishes.
 * DELETE removes the thread and leaves the project and its scans.
 * @param {object} chat Chat service created with the application.
 * @param {object} intake Intake that builds the briefing from the scan.
 * @returns {import('express').Router} Router mounted under the project.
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
