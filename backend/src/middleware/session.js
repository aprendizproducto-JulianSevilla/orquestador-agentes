/**
 * Carga la cookie de sesión, adjunta el usuario actual y comprueba CSRF en escrituras.
 * establishSession sustituye cualquier sesión previa y fija la cookie httpOnly.
 * Una cookie caducada o desconocida se trata como anónima.
 * CSRF compara la cookie XSRF-TOKEN con la cabecera X-XSRF-TOKEN.
 * La dirección del cliente se guarda para eventos de audit y por defecto no se confía en cabeceras reenviadas.
 * @param {import('express').Request} req Petición que recibe req.user y req.session.
 * @param {import('express').Response} res Respuesta que recibe las cookies.
 * @param {string} userId Cuenta dueña de la nueva sesión.
 * @returns {Promise<object>} Sesión almacenada.
 * discardSession borra la sesión en servidor y limpia la cookie.
 * saveSession persiste el state OAuth en la sesión anónima.
 * Una cuenta deshabilitada se carga como anónima aunque la cookie siga presente.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { config as loadConfig } from "../config.js";
import { csrfRejected, instancePath, sendProblem, unauthenticated } from "../errors.js";
import { User } from "../users/userModel.js";

const SESSION_COOKIE = "orq.session";
const CSRF_COOKIE = "XSRF-TOKEN";
const CSRF_HEADER = "x-xsrf-token";
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

const sessionSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    userId: { type: String },
    oauthState: { type: String },
    expiresAt: { type: Date, required: true },
  },
  { collection: "sessions", versionKey: false },
);

const Session = mongoose.models.Session || mongoose.model("Session", sessionSchema);

const PUBLIC = new Set([
  "GET /api/auth/csrf",
  "GET /api/auth/providers",
  "POST /api/auth/login",
  "POST /api/auth/logout",
]);

export function sessionMiddleware() {
  return async (req, res, next) => {
    try {
      await loadSession(req);
      if (isUnsafe(req.method) && !csrfMatches(req)) {
        sendProblem(res, req, csrfRejected());
        return;
      }
      const path = instancePath(req);
      if (path.startsWith("/api") && !PUBLIC.has(`${req.method} ${path}`) && !req.user) {
        sendProblem(res, req, unauthenticated());
        return;
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

export async function establishSession(req, res, userId) {
  if (req.session) {
    await Session.deleteOne({ _id: req.session._id });
  }
  const session = await Session.create({
    _id: crypto.randomBytes(32).toString("base64url"),
    userId,
    expiresAt: expiry(),
  });
  req.session = session;
  req.user = await loadUser(userId);
  setSessionCookie(res, session._id);
  return session;
}

export async function ensureAnonymousSession(req, res) {
  if (req.session) {
    return req.session;
  }
  const session = await Session.create({
    _id: crypto.randomBytes(32).toString("base64url"),
    expiresAt: expiry(),
  });
  req.session = session;
  setSessionCookie(res, session._id);
  return session;
}

export async function saveSession(session) {
  session.expiresAt = expiry();
  await session.save();
}

export async function discardSession(req, res) {
  if (req.session) {
    await Session.deleteOne({ _id: req.session._id });
  }
  req.session = null;
  req.user = null;
  res.clearCookie(SESSION_COOKIE, { ...cookieBase(), httpOnly: true });
}

export function ensureCsrfCookie(req, res) {
  const existing = readCookie(req, CSRF_COOKIE);
  const token = existing || crypto.randomBytes(32).toString("base64url");
  if (!existing) {
    res.cookie(CSRF_COOKIE, token, { ...cookieBase(), httpOnly: false });
  }
  return token;
}

export function clientAddress(req) {
  const forwarded = req.get("x-forwarded-for");
  const value = forwarded ? forwarded.split(",")[0].trim() : req.ip;
  if (!value) {
    return null;
  }
  return value.slice(0, 64);
}

async function loadSession(req) {
  req.session = null;
  req.user = null;
  const sid = readCookie(req, SESSION_COOKIE);
  if (!sid) {
    return;
  }
  const session = await Session.findById(sid);
  if (!session || session.expiresAt <= new Date()) {
    if (session) {
      await Session.deleteOne({ _id: session._id });
    }
    return;
  }
  session.expiresAt = expiry();
  await session.save();
  req.session = session;
  if (session.userId) {
    req.user = await loadUser(session.userId);
  }
}

async function loadUser(userId) {
  const user = await User.findById(userId).select("email displayName role status");
  if (!user || user.status !== "ACTIVE") {
    return null;
  }
  return {
    id: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}

function csrfMatches(req) {
  const cookie = readCookie(req, CSRF_COOKIE);
  const header = req.get(CSRF_HEADER);
  if (!cookie || !header) {
    return false;
  }
  const left = Buffer.from(cookie);
  const right = Buffer.from(header);
  if (left.length !== right.length) {
    return false;
  }
  return crypto.timingSafeEqual(left, right);
}

function isUnsafe(method) {
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && method !== "TRACE";
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) {
    return null;
  }
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

function setSessionCookie(res, id) {
  res.cookie(SESSION_COOKIE, id, {
    ...cookieBase(),
    httpOnly: true,
    maxAge: EIGHT_HOURS_MS,
  });
}

function cookieBase() {
  const { sameSite, secure } = loadConfig().cookies;
  return { path: "/", sameSite, secure };
}

function expiry() {
  return new Date(Date.now() + EIGHT_HOURS_MS);
}
