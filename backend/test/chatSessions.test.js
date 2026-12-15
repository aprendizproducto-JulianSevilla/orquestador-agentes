/**
 * Session routes keep each thread and its messages apart.
 * A reader receives 403. A member can create, rename, and delete.
 * Connecting a project or starting its first scan opens the initial thread.
 * The project and its scans stay when a thread is deleted.
 * Messages written in one thread stay out of the other.
 */
import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { ChatMessage } from "../src/chat/chatService.js";
import { ChatSession } from "../src/chat/chatSessionModel.js";
import { Project } from "../src/projects/projectModel.js";
import { Scan } from "../src/scans/scanModel.js";
import { authed, clearDb, createUser, login, startMongo, stopMongo, testConfig, waitForScan } from "./helpers.js";

let mongo;

beforeAll(async () => {
  mongo = await startMongo();
});

afterEach(async () => {
  await clearDb();
});

afterAll(async () => {
  await stopMongo(mongo);
});

async function seedProject(userId) {
  const projectId = crypto.randomUUID();
  const now = new Date();
  await Project.create({
    _id: projectId,
    owner: "acme",
    name: "widget",
    repositoryUrl: `https://github.com/acme/${projectId.slice(0, 8)}`,
    branch: "main",
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
  });
  await Scan.create({
    _id: crypto.randomUUID(),
    projectId,
    status: "COMPLETED",
    percent: 100,
    filesRead: 1,
    filesSkipped: 0,
    paths: ["README.md"],
    stage: "completed",
    createdBy: userId,
    startedAt: now,
    finishedAt: now,
  });
  return projectId;
}

describe("chat sessions", () => {
  it("creates, renames, isolates, and deletes a thread for a member", async () => {
    const app = createApp({ config: testConfig(), cloner: async () => {} });
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    const projectId = await seedProject(member._id);
    const { agent } = await login(app, "member@example.com");
    const http = authed(agent);
    const root = `/api/projects/${projectId}/sessions`;

    const created = await http.post(root).send({});
    expect(created.status).toBe(201);
    expect(created.body.title).toBe("Nueva auditoría");
    expect(created.body.id).toMatch(/^ses_/);

    const named = await http.post(root).send({ title: "Revisión de seguridad" });
    expect(named.status).toBe(201);
    await ChatMessage.create({
      _id: crypto.randomUUID(),
      projectId,
      sessionId: named.body.id,
      role: "USER",
      agent: "COORDINATOR",
      content: "Solo esta sesión",
      citations: [],
      createdAt: new Date(),
    });

    const renamed = await agent.put(`${root}/${created.body.id}`).set("X-XSRF-TOKEN", agent.csrf).send({ title: "Auditoría Fase 4" });
    expect(renamed.status).toBe(200);
    expect(renamed.body.title).toBe("Auditoría Fase 4");

    const listed = await http.get(root);
    expect(listed.status).toBe(200);
    expect(listed.body.map((item) => item.title)).toContain("Auditoría Fase 4");
    const own = await http.get(`${root}/${named.body.id}/messages`);
    const other = await http.get(`${root}/${created.body.id}/messages`);
    expect(own.body.map((item) => item.content)).toEqual(["Solo esta sesión"]);
    expect(other.body).toEqual([]);

    const removed = await http.delete(`${root}/${named.body.id}`);
    expect(removed.status).toBe(204);
    expect(await ChatMessage.countDocuments({ sessionId: named.body.id })).toBe(0);
    expect(await ChatSession.countDocuments({ _id: created.body.id })).toBe(1);
    expect(await Project.exists({ _id: projectId })).toBeTruthy();
    expect(await Scan.countDocuments({ projectId })).toBe(1);
  });

  it("refuses a reader and opens the initial thread on connect and on the first scan", async () => {
    const app = createApp({ config: testConfig(), cloner: async () => {} });
    const adminUser = await createUser({ email: "admin@example.com", role: "ADMIN" });
    await createUser({ email: "reader@example.com", role: "READONLY" });
    const admin = await login(app, "admin@example.com");
    const reader = await login(app, "reader@example.com");
    const http = authed(admin.agent);

    const connected = await http.post("/api/projects").send({
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
    });
    expect(connected.status).toBe(201);
    const initial = await http.get(`/api/projects/${connected.body.id}/sessions`);
    expect(initial.body[0].title).toBe("Escaneo inicial - widget");
    expect(initial.body[0].id).toMatch(/^ses_/);

    const denied = await authed(reader.agent).get(`/api/projects/${connected.body.id}/sessions`);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("forbidden");

    const projectId = await seedProject(adminUser._id);
    const blocked = await authed(reader.agent).post(`/api/projects/${projectId}/scans`);
    expect(blocked.status).toBe(403);
    expect(await ChatSession.countDocuments({ projectId })).toBe(0);

    const started = await http.post(`/api/projects/${projectId}/scans`);
    expect(started.status).toBe(202);
    const opened = await http.get(`/api/projects/${projectId}/sessions`);
    expect(opened.body[0].title).toBe("Escaneo inicial - widget");
    await waitForScan(admin.agent, projectId);
  });
});
