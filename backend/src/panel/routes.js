/**
 * HTTP route for the home panel summary.
 * Any signed-in person may read it. The session middleware already requires a user.
 *
 * @param {object} [panel] Panel service. Tests can pass a stand-in.
 * @returns {import("express").Router} Router mounted at /api/panel.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { createPanelService } from "./panelService.js";

export function panelRouter(panel = createPanelService()) {
  const router = Router();
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await panel.summary());
  }));
  return router;
}
