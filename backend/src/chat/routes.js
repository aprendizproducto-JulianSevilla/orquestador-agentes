/**
 * HTTP routes that list and post chat messages for one project.
 * @param {object} chat Chat service created with the application.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function chatRouter(chat) {
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await chat.list(req.params.projectId));
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const message = await chat.post(req.user, req.params.projectId, req.body, clientAddress(req));
    sendJson(res, 201, message);
  }));

  return router;
}
