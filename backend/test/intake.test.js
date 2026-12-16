import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createChatIntake } from "../src/chat/intake.js";
import { Project } from "../src/projects/projectModel.js";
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

describe("chat intake", () => {
  it("registers a bare repository and starts a scan", async () => {
    const user = await createUser({ email: "admin@example.com", role: "ADMIN" });
    const scans = { start: vi.fn(async () => ({ id: "s1", status: "RUNNING", percent: 0 })) };
    const chat = { post: vi.fn() };
    const intake = createChatIntake({ chat, scans });
    const result = await intake.command(
      { id: user._id, role: "ADMIN" },
      { agent: "COORDINATOR", message: "acme/widget" },
      "127.0.0.1",
    );
    expect(result.briefingPending).toBe(true);
    expect(result.project.repositoryUrl).toBe("https://github.com/acme/widget");
    expect(scans.start).toHaveBeenCalledOnce();
    expect(chat.post).not.toHaveBeenCalled();
    const stored = await Project.findOne({ name: "widget" });
    expect(stored.owner).toBe("acme");
    expect(stored.branch).toBe("");
  });

  it("clears a stale main branch when the chat source has no explicit branch", async () => {
    const user = await createUser({ email: "admin@example.com", role: "ADMIN" });
    const now = new Date();
    await Project.create({
      _id: "p-cors",
      owner: "expressjs",
      name: "cors",
      repositoryUrl: "https://github.com/expressjs/cors",
      branch: "main",
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    const scans = { start: vi.fn(async () => ({ id: "s1", status: "RUNNING", percent: 0 })) };
    const intake = createChatIntake({ chat: { post: vi.fn() }, scans });
    await intake.command(
      { id: user._id, role: "ADMIN" },
      { agent: "COORDINATOR", message: "https://github.com/expressjs/cors" },
      "127.0.0.1",
    );
    const stored = await Project.findOne({ repositoryUrl: "https://github.com/expressjs/cors" });
    expect(stored.branch).toBe("");
  });

  it("asks the selected agent when the message is a question", async () => {
    const user = await createUser({ email: "member@example.com", role: "MEMBER" });
    const now = new Date();
    const project = await Project.create({
      _id: "p1",
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    const scans = { start: vi.fn() };
    const chat = { post: vi.fn(async () => ({ id: "m1", role: "ASSISTANT", content: "respuesta" })) };
    const intake = createChatIntake({ chat, scans });
    const result = await intake.command(
      { id: user._id, role: "MEMBER" },
      { agent: "QA", message: "¿Qué hace App?" },
      "127.0.0.1",
    );
    expect(result.briefingPending).toBe(false);
    expect(chat.post).toHaveBeenCalledWith(
      { id: user._id, role: "MEMBER" },
      project._id,
      { agent: "QA", message: "¿Qué hace App?" },
      "127.0.0.1",
    );
    expect(scans.start).not.toHaveBeenCalled();
  });
});
