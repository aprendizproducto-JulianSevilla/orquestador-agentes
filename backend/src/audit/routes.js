/**
 * HTTP route for the log screen.
 * Any signed-in person may filter the stored audit events. The query does not write.
 *
 * @returns {import("express").Router} Router mounted at /api/audit.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { queryAuditLog } from "./auditLog.js";

export function auditRouter() {
  const router = Router();
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await queryAuditLog({
      agent: req.query.agent,
      level: req.query.level,
      q: req.query.q,
    }));
  }));
  return router;
}
