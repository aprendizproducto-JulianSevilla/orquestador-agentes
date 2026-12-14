import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createChatService } from "../src/chat/chatService.js";
import { Project } from "../src/projects/projectModel.js";
import { Scan } from "../src/scans/scanModel.js";
import { clearDb, createUser, startMongo, stopMongo } from "./helpers.js";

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

async function seedReadyProject(userId) {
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
  return projectId;
}

describe("chat service", () => {
  it("keeps only citations that name a scanned file on line 1", async () => {
    const user = await createUser({ email: "member@example.com", role: "MEMBER" });
    const projectId = await seedReadyProject(user._id);
    const chat = createChatService({
      llm: {
        complete: async () => ({
          content: "Mira el readme.",
          citations: [
            { path: "README.md", line: 1 },
            { path: "README.md", line: 4 },
            { path: "missing.js", line: 1 },
          ],
        }),
      },
    });
    const reply = await chat.post(
      { id: user._id, role: "MEMBER" },
      projectId,
      { agent: "ANALYST", message: "¿Qué hay en el readme?" },
      "127.0.0.1",
    );
    expect(reply.role).toBe("ASSISTANT");
    expect(reply.citations).toEqual([{ path: "README.md", line: 1 }]);
    const history = await chat.list(projectId);
    expect(history.map((message) => message.role)).toEqual(["USER", "ASSISTANT"]);
  });

  it("refuses a reader and a project that has no completed scan", async () => {
    const reader = await createUser({ email: "reader@example.com", role: "READONLY" });
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    const projectId = crypto.randomUUID();
    const now = new Date();
    await Project.create({
      _id: projectId,
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: member._id,
      createdAt: now,
      updatedAt: now,
    });
    const chat = createChatService({ llm: { complete: async () => ({ content: "no", citations: [] }) } });
    await expect(chat.post({ id: reader._id, role: "READONLY" }, projectId, { agent: "QA", message: "Hola" }, null)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(chat.post({ id: member._id, role: "MEMBER" }, projectId, { agent: "QA", message: "Hola" }, null)).rejects.toMatchObject({
      code: "chat_not_ready",
    });
    await expect(chat.list(crypto.randomUUID())).rejects.toMatchObject({ code: "project_not_found" });
  });
});
