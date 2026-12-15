/**
 * Loads .env and returns the settings the server and the tests share.
 * The token key, the admin seed, and the GitHub OAuth client come from the environment.
 * A missing file falls back to .env.example so local startup still has names for the variables.
 * FRONTEND_URL is the browser origin allowed by CORS. It defaults to the local Vite server.
 * NODE_ENV selects the cookie flags: production uses SameSite=None and Secure.
 * @returns {object} Port, MongoDB URI, admin seed, GitHub client, token key, and cookie flags.
 */
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = path.resolve(backendRoot, "..");

let loaded = false;

export function loadEnv() {
  if (loaded || process.env.ORQUESTADOR_SKIP_DOTENV === "1") {
    loaded = true;
    return;
  }
  loaded = true;
  const envPath = path.join(repoRoot, ".env");
  const examplePath = path.join(repoRoot, ".env.example");
  const chosen = fs.existsSync(envPath) ? envPath : examplePath;
  if (fs.existsSync(chosen)) {
    dotenv.config({ path: chosen });
  }
}

function normalizeOrigin(value) {
  const raw = value == null || String(value).trim() === "" ? "http://localhost:5173" : String(value).trim();
  return raw.replace(/\/+$/, "");
}

function blankToNull(value) {
  if (value == null) {
    return null;
  }
  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
}

export function config() {
  loadEnv();
  const port = Number(process.env.PORT || 8080);
  const nodeEnv = process.env.NODE_ENV || "development";
  const production = nodeEnv === "production";
  return {
    port: Number.isInteger(port) && port > 0 ? port : 8080,
    nodeEnv,
    frontendUrl: normalizeOrigin(process.env.FRONTEND_URL),
    cookies: production
      ? { sameSite: "none", secure: true }
      : { sameSite: "lax", secure: false },
    mongoUri: process.env.MONGODB_URI || "mongodb://localhost:27017/orquestador_agentes",
    admin: {
      email: process.env.APP_ADMIN_EMAIL || "",
      password: process.env.APP_ADMIN_PASSWORD || "",
      displayName: process.env.APP_ADMIN_DISPLAY_NAME || "Administrador",
    },
    github: {
      clientId: blankToNull(process.env.GITHUB_CLIENT_ID),
      clientSecret: blankToNull(process.env.GITHUB_CLIENT_SECRET),
    },
    tokenKey: blankToNull(process.env.APP_TOKEN_KEY),
  };
}
