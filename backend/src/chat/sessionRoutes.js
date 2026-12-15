/**
 * HTTP routes for the independent chat threads of one project.
 * List and messages are newest-activity first for the list, chronological for the thread.
 * Create, rename, and delete require a member or an administrator and the CSRF header.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";
import { createSessionService } from "./sessionService.js";

export function sessionRouter() {
  const sessions = createSessionService();
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await sessions.list(req.user, req.params.projectId));
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const session = await sessions.create(req.user, req.params.projectId, req.body, clientAddress(req));
    sendJson(res, 201, session);
  }));

  router.get("/:sessionId/messages", asyncHandler(async (req, res) => {
    const messages = await sessions.messages(req.user, req.params.projectId, req.params.sessionId);
    sendJson(res, 200, messages);
  }));

  router.put("/:sessionId", asyncHandler(async (req, res) => {
    const session = await sessions.rename(
      req.user,
      req.params.projectId,
      req.params.sessionId,
      req.body,
      clientAddress(req),
    );
    sendJson(res, 200, session);
  }));

  router.delete("/:sessionId", asyncHandler(async (req, res) => {
    await sessions.remove(req.user, req.params.projectId, req.params.sessionId, clientAddress(req));
    res.status(204).end();
  }));

  return router;
}
