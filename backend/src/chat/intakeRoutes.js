/**
 * HTTP entry for a chat command that may not have a project yet.
 * The body is the selected agent and the message.
 * @param {object} intake Chat intake created with the scan service.
 * @returns {import('express').Router} Router mounted at /api/chat.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function intakeRouter(intake) {
  const router = Router();

  router.post("/", asyncHandler(async (req, res) => {
    const result = await intake.command(req.user, req.body, clientAddress(req));
    sendJson(res, 201, result);
  }));

  return router;
}
