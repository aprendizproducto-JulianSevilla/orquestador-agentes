/**
 * HTTP routes for inviting people and changing who has access.
 * Writes require the CSRF header. The service checks the administrator role.
 *
 * @param {object} users User service created with the application.
 * @returns {import("express").Router} Router mounted at /api/users.
 */
import { Router } from "express";
import { sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress } from "../middleware/session.js";

export function userRouter(users) {
  const router = Router();

  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await users.list(req.user));
  }));

  router.post("/", asyncHandler(async (req, res) => {
    const person = await users.invite(req.user, req.body, clientAddress(req));
    sendJson(res, 201, person);
  }));

  router.patch("/:userId", asyncHandler(async (req, res) => {
    const person = await users.updateRole(req.user, req.params.userId, req.body, clientAddress(req));
    sendJson(res, 200, person);
  }));

  router.delete("/:userId", asyncHandler(async (req, res) => {
    await users.remove(req.user, req.params.userId, clientAddress(req));
    res.status(204).send();
  }));

  return router;
}
