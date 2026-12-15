/**
 * Shared fixtures for the backend Vitest suite.
 * startMongo runs an in-memory MongoDB and clearDb empties it between tests.
 * createUser stores an active account with a known password hash.
 * login and authed drive the HTTP API with the CSRF cookie already set.
 * waitForScan polls until a scan leaves the running state.
 */
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { connectDb, disconnectDb } from "../src/db.js";
import { User } from "../src/users/userModel.js";

export function testConfig(overrides = {}) {
  return {
    port: 0,
    nodeEnv: process.env.NODE_ENV || "test",
    frontendUrl: "http://localhost:5173",
    cookies: { sameSite: "lax", secure: false },
    mongoUri: "mongodb://127.0.0.1/unused",
    admin: { email: "", password: "", displayName: "Administrador" },
    github: { clientId: null, clientSecret: null },
    tokenKey: null,
    ...overrides,
  };
}

export async function startMongo() {
  const server = await MongoMemoryServer.create({
    instance: { launchTimeout: 120000 },
  });
  await connectDb(server.getUri());
  return server;
}

export async function stopMongo(server) {
  await disconnectDb();
  if (server) {
    await server.stop();
  }
}

export async function clearDb() {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
}

export async function createUser({ email, password = "password-ok-12", role = "ADMIN", status = "ACTIVE", displayName = "Persona" }) {
  const now = new Date();
  return User.create({
    _id: crypto.randomUUID(),
    email,
    displayName,
    passwordHash: bcrypt.hashSync(password, 4),
    role,
    status,
    createdAt: now,
    updatedAt: now,
  });
}

export async function login(app, email, password = "password-ok-12") {
  const agent = request.agent(app);
  const csrf = await agent.get("/api/auth/csrf");
  const token = csrfToken(csrf);
  const response = await agent.post("/api/auth/login").set("X-XSRF-TOKEN", token).send({ email, password });
  agent.csrf = token;
  return { agent, response };
}

export function authed(agent) {
  return {
    get: (url) => agent.get(url),
    post: (url) => agent.post(url).set("X-XSRF-TOKEN", agent.csrf),
    patch: (url) => agent.patch(url).set("X-XSRF-TOKEN", agent.csrf),
    delete: (url) => agent.delete(url).set("X-XSRF-TOKEN", agent.csrf),
  };
}

export function csrfToken(response) {
  const cookies = response.headers["set-cookie"] || [];
  const raw = cookies.find((cookie) => cookie.startsWith("XSRF-TOKEN="));
  if (!raw) {
    throw new Error("Missing CSRF cookie");
  }
  return decodeURIComponent(raw.split(";")[0].slice("XSRF-TOKEN=".length));
}

export async function waitForScan(agent, projectId) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const response = await agent.get(`/api/projects/${projectId}/scans/latest`);
    if (response.status === 200 && response.body.status !== "RUNNING") {
      return response.body;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error("The scan did not finish");
}
