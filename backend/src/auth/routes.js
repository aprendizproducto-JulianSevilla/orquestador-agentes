/**
 * Rutas HTTP de sesión actual, token CSRF, login con contraseña y logout.
 * Login y logout requieren la cabecera CSRF. La cookie de sesión es httpOnly.
 * @param {{ github: { configured: Function } }} deps Helper de GitHub usado por la ruta de proveedores.
 * @returns {import('express').Router} Router montado en /api/auth.
 */
import { Router } from "express";
import { recordAudit } from "../audit/auditService.js";
import { sendJson, validationError } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress, discardSession, ensureCsrfCookie } from "../middleware/session.js";
import { loginWithPassword } from "./authService.js";
import { toCurrentUser } from "../users/userModel.js";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function authRouter({ github }) {
  const router = Router();

  router.get("/csrf", (req, res) => {
    ensureCsrfCookie(req, res);
    sendJson(res, 200, { headerName: "X-XSRF-TOKEN", parameterName: "_csrf" });
  });

  router.get("/providers", (req, res) => {
    sendJson(res, 200, { github: github.configured() });
  });

  router.get("/me", (req, res) => {
    const profile = toCurrentUser(req.user);
    const raw = req.session?._id;
    sendJson(res, 200, raw ? { ...profile, sessionId: `ses_${raw}` } : profile);
  });

  router.post("/login", asyncHandler(async (req, res) => {
    const errors = validateLogin(req.body);
    if (errors.length > 0) {
      throw validationError(errors);
    }
    req.ipAddress = clientAddress(req);
    const user = await loginWithPassword(req, res, req.body.email, req.body.password);
    sendJson(res, 200, user);
  }));

  router.post("/logout", asyncHandler(async (req, res) => {
    if (req.user) {
      await recordAudit(req.user.id, "LOGOUT", "session", req.user.id, null, clientAddress(req));
    }
    await discardSession(req, res);
    res.status(204).send();
  }));

  return router;
}

function validateLogin(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [{ field: "email", message: "El correo es obligatorio." }];
  }
  const errors = [];
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email) {
    errors.push({ field: "email", message: "El correo es obligatorio." });
  } else if (email.length > 320) {
    errors.push({ field: "email", message: "El correo es demasiado largo." });
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.push({ field: "email", message: "Introduce un correo válido." });
  }
  if (!password || !password.trim()) {
    errors.push({ field: "password", message: "La contraseña es obligatoria." });
  } else if (password.length > 200) {
    errors.push({ field: "password", message: "La contraseña es demasiado larga." });
  }
  return errors;
}
