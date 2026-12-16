/**
 * Direct coverage for the chat session service.
 * A member can list, create, rename, and delete a thread.
 * Deleting a thread removes its messages and leaves the project.
 * A reader is refused before any session is written.
 */
import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { ChatMessage } from "../src/chat/chatService.js";
import { createSessionService } from "../src/chat/sessionService.js";
import { Project } from "../src/projects/projectModel.js";
import { clearDb, createUser, startMongo, stopMongo } from "./helpers.js";

const service = createSessionService();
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
  return projectId;
}

describe("session service", () => {
  it("lists, creates, renames, and deletes a thread", async () => {
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    const user = { id: member._id, role: "MEMBER" };
    const projectId = await seedProject(member._id);

    expect(await service.list(user, projectId)).toEqual([]);
    const created = await service.create(user, projectId, {}, "127.0.0.1");
    expect(created.title).toBe("Nueva auditoría");
    expect(created.id).toMatch(/^ses_/);

    const renamed = await service.rename(user, projectId, created.id, { title: "Revisión" }, "127.0.0.1");
    expect(renamed.title).toBe("Revisión");
    expect((await service.list(user, projectId)).map((item) => item.title)).toEqual(["Revisión"]);

    await ChatMessage.create({
      _id: crypto.randomUUID(),
      projectId,
      sessionId: created.id,
      role: "USER",
      agent: "COORDINATOR",
      content: "Hola",
      createdAt: new Date(),
    });
    expect(await service.messages(user, projectId, created.id)).toHaveLength(1);

    await service.remove(user, projectId, created.id, "127.0.0.1");
    expect(await service.list(user, projectId)).toEqual([]);
    expect(await ChatMessage.countDocuments({ projectId })).toBe(0);
  });

  it("refuses a reader and a missing project", async () => {
    const reader = await createUser({ email: "reader@example.com", role: "READONLY" });
    await expect(service.list({ id: reader._id, role: "READONLY" }, "missing")).rejects.toMatchObject({ code: "forbidden" });
    const member = await createUser({ email: "member2@example.com", role: "MEMBER" });
    await expect(service.list({ id: member._id, role: "MEMBER" }, "missing")).rejects.toMatchObject({ code: "project_not_found" });
  });
});
