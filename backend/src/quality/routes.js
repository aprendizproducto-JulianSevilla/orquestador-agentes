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
