/**
 * Signs a person in with a password or with a GitHub account that was already invited.
 * Unknown and inactive accounts get the same failure so the response does not reveal which one it was.
 * GitHub login links the provider id to the invited email the first time it succeeds.
 * loginWithPassword opens a session cookie and records LOGIN_SUCCESS.
 * @param {import('express').Request} req Request that receives the session.
 * @param {import('express').Response} res Response that receives the cookie.
 * @param {string} email Address entered on the login form.
 * @param {string} password Plain password checked against the stored hash.
 * @returns {Promise<object>} The current user without the password hash.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { authenticationFailed } from "../errors.js";
import { establishSession } from "../middleware/session.js";
import { normalizeEmail } from "../users/authorization.js";
import { toCurrentUser, User } from "../users/userModel.js";
import { verifyPassword } from "./passwords.js";

export async function loginWithPassword(req, res, email, password) {
  const normalized = normalizeEmail(email);
  const user = await User.findOne({ email: normalized });
  if (!user) {
    await verifyPassword(password, null);
    await recordAudit(null, "LOGIN_FAILURE", "session", null, "rejected", req.ipAddress);
    throw authenticationFailed();
  }
  if (user.status !== "ACTIVE") {
    await recordAudit(null, "LOGIN_FAILURE", "session", null, "inactive", req.ipAddress);
    throw authenticationFailed();
  }
  const matches = await verifyPassword(password, user.passwordHash);
  if (!matches) {
    await recordAudit(null, "LOGIN_FAILURE", "session", null, "rejected", req.ipAddress);
    throw authenticationFailed();
  }
  await establishSession(req, res, user._id);
  await recordAudit(user._id, "LOGIN_SUCCESS", "session", user._id, "password", req.ipAddress);
  return toCurrentUser(user);
}

export async function authenticateGitHub({ githubId, githubLogin, email, ipAddress }) {
  if (!githubId || !String(githubId).trim() || String(githubId).trim().length > 64) {
    await deny("github_profile", ipAddress);
    return { ok: false, code: "github_profile" };
  }
  if (!email || !String(email).trim() || normalizeEmail(email).length > 320) {
    await deny("github_email", ipAddress);
    return { ok: false, code: "github_email" };
  }
  const normalizedId = String(githubId).trim();
  const normalizedEmail = normalizeEmail(email);
  try {
    const result = await decide(normalizedId, blankToNull(githubLogin), normalizedEmail, ipAddress);
    if (!result.ok) {
      await deny(result.code, ipAddress);
    }
    return result;
  } catch (error) {
    if (error?.code === 11000) {
      await deny("github_conflict", ipAddress);
      return { ok: false, code: "github_conflict" };
    }
    throw error;
  }
}

async function decide(githubId, githubLogin, email, ipAddress) {
  const byGitHub = await User.findOne({ githubId });
  if (byGitHub) {
    return activeSession(byGitHub, ipAddress);
  }
  const byEmail = await User.findOne({ email });
  if (!byEmail) {
    return { ok: false, code: "not_invited" };
  }
  if (byEmail.status !== "ACTIVE") {
    return { ok: false, code: "inactive" };
  }
  if (byGitHubIdConflict(byEmail, githubId)) {
    return { ok: false, code: "github_conflict" };
  }
  if (!byEmail.githubId) {
    byEmail.githubId = githubId;
    byEmail.githubLogin = githubLogin || undefined;
    byEmail.updatedAt = new Date();
    await byEmail.save();
    await recordAudit(byEmail._id, "GITHUB_LINKED", "user", byEmail._id, "github", ipAddress);
  }
  await recordAudit(byEmail._id, "LOGIN_SUCCESS", "session", byEmail._id, "github", ipAddress);
  return { ok: true, user: byEmail };
}

function byGitHubIdConflict(user, githubId) {
  return user.githubId != null && user.githubId !== githubId;
}

async function activeSession(user, ipAddress) {
  if (user.status !== "ACTIVE") {
    return { ok: false, code: "inactive" };
  }
  await recordAudit(user._id, "LOGIN_SUCCESS", "session", user._id, "github", ipAddress);
  return { ok: true, user };
}

async function deny(code, ipAddress) {
  await recordAudit(null, "LOGIN_DENIED", "session", null, code, ipAddress);
}

function blankToNull(value) {
  if (value == null || String(value).trim() === "") {
    return null;
  }
  const trimmed = String(value).trim();
  return trimmed.length <= 80 ? trimmed : trimmed.slice(0, 80);
}

export function publicOAuthCode(code) {
  if (code === "not_invited" || code === "inactive" || code === "github_email" || code === "github_conflict" || code === "github_profile") {
    return code;
  }
  return "oauth";
}

export function newState() {
  return crypto.randomBytes(24).toString("base64url");
}
