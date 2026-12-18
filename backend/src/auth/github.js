/**
 * Rutas Express del flujo OAuth de GitHub con authorization-code.
 * La ruta de inicio guarda un state aleatorio en sesión anónima y redirige a GitHub.
 * El callback comprueba ese state, intercambia el code y lee el perfil del usuario.
 * Solo un email que ya pertenece a un usuario invitado puede abrir sesión.
 * El client id y el secret quedan en la configuración del servidor y no se envían al navegador.
 * Una configuración GitHub ausente redirige de vuelta al login.
 * @param {{ settings: object, fetchImpl: Function }} options Configuración de la app e implementación de fetch.
 * @returns {{ configured: Function, oauthRouter: import('express').Router, callbackRouter: import('express').Router }} Routers montados por la app.
 * La petición de perfil usa un user agent fijo y el token que devuelve GitHub.
 * Los error codes públicos se limitan al conjunto que la página de login sabe mostrar.
 * Los intentos fallidos se auditan sin el authorization code ni el access token.
 */
import crypto from "node:crypto";
import { Router } from "express";
import { recordAudit } from "../audit/auditService.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { clientAddress, discardSession, ensureAnonymousSession, establishSession, saveSession } from "../middleware/session.js";
import { authenticateGitHub, newState, publicOAuthCode } from "./authService.js";
import { toCurrentUser } from "../users/userModel.js";

const USER_AGENT = "orquestador";

export function createGithubAuth({ settings, fetchImpl }) {
  function configured() {
    return Boolean(settings.github.clientId && settings.github.clientSecret);
  }

  const oauthRouter = Router();
  oauthRouter.get("/authorization/github", asyncHandler(async (req, res) => {
    if (!configured()) {
      res.redirect("/login?error=oauth");
      return;
    }
    const session = await ensureAnonymousSession(req, res);
    const state = newState();
    session.oauthState = state;
    await saveSession(session);
    const redirectUri = callbackUrl(req);
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", settings.github.clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    res.redirect(url.toString());
  }));

  const callbackRouter = Router();
  callbackRouter.get("/code/github", asyncHandler(async (req, res) => {
    const ipAddress = clientAddress(req);
    if (!configured()) {
      await fail(req, res, ipAddress);
      return;
    }
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const code = typeof req.query.code === "string" ? req.query.code : "";
    if (!code || !req.session?.oauthState || !safeEqual(req.session.oauthState, state)) {
      await fail(req, res, ipAddress);
      return;
    }
    req.session.oauthState = null;
    await saveSession(req.session);
    try {
      const token = await exchangeCode(fetchImpl, settings, code, callbackUrl(req));
      const profile = await loadProfile(fetchImpl, token);
      const result = await authenticateGitHub({
        githubId: profile.id,
        githubLogin: profile.login,
        email: profile.email,
        ipAddress,
      });
      if (!result.ok) {
        await discardSession(req, res);
        res.redirect(`/login?error=${publicOAuthCode(result.code)}`);
        return;
      }
      await establishSession(req, res, result.user._id);
      res.redirect("/");
    } catch (error) {
      console.warn(`GitHub login could not be completed (${error?.name || "Error"})`);
      await fail(req, res, ipAddress);
    }
  }));

  return { configured, oauthRouter, callbackRouter };
}

export function chooseVerifiedEmail(emails) {
  if (!Array.isArray(emails) || emails.length === 0) {
    return null;
  }
  const primary = emails.find((item) => item?.verified && item?.primary && hasText(item.email));
  if (primary) {
    return primary.email;
  }
  const verified = emails.find((item) => item?.verified && hasText(item.email));
  return verified ? verified.email : null;
}

async function exchangeCode(fetchImpl, settings, code, redirectUri) {
  const body = new URLSearchParams({
    client_id: settings.github.clientId,
    client_secret: settings.github.clientSecret,
    code,
    redirect_uri: redirectUri,
  });
  const response = await fetchImpl("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": USER_AGENT,
    },
    body,
  });
  if (!response.ok) {
    throw new Error("GitHubToken");
  }
  const payload = await response.json();
  if (!payload?.access_token) {
    throw new Error("GitHubToken");
  }
  return payload.access_token;
}

async function loadProfile(fetchImpl, token) {
  const response = await fetchImpl("https://api.github.com/user", { headers: githubHeaders(token) });
  if (!response.ok) {
    throw new Error("GitHubProfile");
  }
  const profile = await response.json();
  let email = hasText(profile.email) ? profile.email : null;
  if (!email) {
    email = await primaryEmail(fetchImpl, token);
  }
  return {
    id: profile.id == null ? "" : String(profile.id),
    login: profile.login == null ? "" : String(profile.login),
    email,
  };
}

async function primaryEmail(fetchImpl, token) {
  try {
    const response = await fetchImpl("https://api.github.com/user/emails", { headers: githubHeaders(token) });
    if (!response.ok) {
      console.warn(`GitHub email lookup failed with status ${response.status}`);
      return null;
    }
    return chooseVerifiedEmail(await response.json());
  } catch (error) {
    console.warn(`GitHub email lookup failed (${error?.name || "Error"})`);
    return null;
  }
}

function githubHeaders(token) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": USER_AGENT,
  };
}

async function fail(req, res, ipAddress) {
  await recordAudit(null, "LOGIN_DENIED", "session", null, "oauth", ipAddress);
  await discardSession(req, res);
  res.redirect("/login?error=oauth");
}

function callbackUrl(req) {
  const forwardedProto = req.get("x-forwarded-proto");
  const proto = forwardedProto ? forwardedProto.split(",")[0].trim() : req.protocol;
  const forwardedHost = req.get("x-forwarded-host");
  const host = forwardedHost ? forwardedHost.split(",")[0].trim() : req.get("host");
  return `${proto}://${host}/login/oauth2/code/github`;
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}
