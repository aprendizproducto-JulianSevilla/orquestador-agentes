/**
 * DELETE /api/projects/:projectId/chat removes the thread for a writer.
 * A reader receives 403. The project and its scans stay.
 * The route requires the session cookie and the CSRF header.
 * CHAT_CLEARED is stored once for each successful clear.
 */
import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { AuditEvent } from "../src/audit/auditService.js";
import { ChatMessage } from "../src/chat/chatService.js";
import { Project } from "../src/projects/projectModel.js";
import { Scan } from "../src/scans/scanModel.js";
import { authed, clearDb, createUser, login, startMongo, stopMongo, testConfig } from "./helpers.js";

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
    repositoryUrl: "https://github.com/acme/widget",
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
  await ChatMessage.create({
    _id: crypto.randomUUID(),
    projectId,
    sessionId: "ses_test",
    role: "USER",
    agent: "COORDINATOR",
    content: "Hola",
    citations: [],
    createdAt: now,
  });
  return projectId;
}

describe("DELETE /api/projects/:projectId/chat", () => {
  it("clears messages for a member and an administrator and refuses a reader", async () => {
    const app = createApp({ config: testConfig() });
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    await createUser({ email: "admin@example.com", role: "ADMIN" });
    await createUser({ email: "reader@example.com", role: "READONLY" });
    const projectId = await seedProject(member._id);
    const memberLogin = await login(app, "member@example.com");
    const adminLogin = await login(app, "admin@example.com");
    const readerLogin = await login(app, "reader@example.com");
    const url = `/api/projects/${projectId}/chat`;

    const missingCsrf = await memberLogin.agent.delete(url);
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.code).toBe("csrf");
    expect(await ChatMessage.countDocuments({ projectId })).toBe(1);

    const denied = await authed(readerLogin.agent).delete(url);
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("forbidden");
    expect(await ChatMessage.countDocuments({ projectId })).toBe(1);

    const cleared = await authed(memberLogin.agent).delete(url);
    expect(cleared.status).toBe(204);
    expect(await ChatMessage.countDocuments({ projectId })).toBe(0);
    expect(await Project.exists({ _id: projectId })).toBeTruthy();
    expect(await Scan.countDocuments({ projectId })).toBe(1);
    expect(await AuditEvent.countDocuments({ action: "CHAT_CLEARED", resourceId: projectId })).toBe(1);

    await ChatMessage.create({
      _id: crypto.randomUUID(),
      projectId,
      sessionId: "ses_test",
      role: "ASSISTANT",
      agent: "QA",
      content: "Listo",
      citations: [],
      createdAt: new Date(),
    });
    const again = await authed(adminLogin.agent).delete(url);
    expect(again.status).toBe(204);
    expect(await ChatMessage.countDocuments({ projectId })).toBe(0);
    expect(await AuditEvent.countDocuments({ action: "CHAT_CLEARED", resourceId: projectId })).toBe(2);
  });
});
