/**
 * Carga .env y devuelve la configuración compartida por el servidor y las pruebas.
 * La clave de token, el admin seed y el cliente OAuth de GitHub vienen del entorno.
 * Si falta el archivo, se usa .env.example para que el arranque local tenga nombres de variables.
 * FRONTEND_URL es el origen del navegador permitido por CORS. Por defecto, el servidor Vite local.
 * NODE_ENV elige las flags de cookie: en producción SameSite=None y Secure.
 * @returns {object} Puerto, URI de MongoDB, admin seed, cliente GitHub, clave de token y flags de cookie.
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
