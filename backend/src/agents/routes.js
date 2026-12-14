/**
 * HTTP routes for agent configuration.
 * Reading is open to any signed-in person. Saving checks the administrator role in the service.
 *
 * @param {object} agents Agent service created with the application.
 * @returns {import("express").Router} Router mounted at /api/agents.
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
