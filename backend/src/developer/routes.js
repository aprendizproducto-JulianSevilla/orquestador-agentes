/**
 * HTTP routes that list, generate, decide, and apply change proposals.
 * Generate answers 201 when at least one proposal was created and 200 otherwise.
 * @param {object} developer Developer service created with the application.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function proposalRouter(developer) {
  const router = Router({ mergeParams: true });

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await developer.list(req.params.projectId));
  }));

  router.post("/generate", asyncHandler(async (req, res) => {
    const result = await developer.generate(req.user, req.params.projectId, clientAddress(req));
    sendJson(res, result.created ? 201 : 200, result.proposals);
  }));

  router.patch("/:proposalId", asyncHandler(async (req, res) => {
    const proposal = await developer.decide(
      req.user,
      req.params.projectId,
      req.params.proposalId,
      req.body,
      clientAddress(req),
    );
    sendJson(res, 200, proposal);
  }));

  router.post("/:proposalId/apply", asyncHandler(async (req, res) => {
    const proposal = await developer.apply(
      req.user,
      req.params.projectId,
      req.params.proposalId,
      clientAddress(req),
    );
    sendJson(res, 200, proposal);
  }));

  return router;
}
