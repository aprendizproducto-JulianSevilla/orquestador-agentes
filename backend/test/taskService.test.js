import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuditEvent } from "../src/audit/auditService.js";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { createDeveloperService } from "../src/developer/developerService.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { Project } from "../src/projects/projectModel.js";
import { createTaskService } from "../src/tasks/taskService.js";
import { clearDb, startMongo, stopMongo } from "./helpers.js";

const TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
const admin = { id: "admin-1", role: "ADMIN", displayName: "Ada" };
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

function service() {
  return createTaskService({
    developer: createDeveloperService({
      cipher: createTokenCipher(TOKEN_KEY),
      publisher: async () => {},
    }),
  });
}

describe("task service", () => {
  it("returns no tasks when nothing is connected yet", async () => {
    const board = await service().list();
    expect(board).toEqual({ project: null, tasks: [] });
    expect(JSON.stringify(board)).toBe('{"project":null,"tasks":[]}');
  });

  it("returns an empty task list when the project has no proposals", async () => {
    const now = new Date();
    await Project.create({
      _id: "p1",
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: admin.id,
      createdAt: now,
      updatedAt: now,
    });
    const board = await service().list();
    expect(board.project).toMatchObject({ owner: "acme", name: "widget" });
    expect(board.tasks).toEqual([]);
  });

  it("links a proposal and approves it without publishing the branch", async () => {
    const now = new Date();
    await Project.create({
      _id: "p1",
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: admin.id,
      createdAt: now,
      updatedAt: now,
    });
    await ChangeProposal.create({
      _id: "c1",
      projectId: "p1",
      auditId: "q1",
      path: "src/Widget.js",
      kind: "MISSING_TEST",
      severity: "MEDIUM",
      title: "Añadir prueba",
      description: "Falta la prueba del widget.",
      patch: "--- /dev/null\n+++ b/src/Widget.js\n+one\n+two\n",
      status: "PENDING",
      workBranch: "fix/qa-aaaaaaaaaaaa",
      createdAt: now,
      updatedAt: now,
    });

    const tasks = service();
    const board = await tasks.list();
    expect(board.project).toMatchObject({ owner: "acme", name: "widget" });
    expect(board.tasks).toHaveLength(1);
    expect(board.tasks[0]).toMatchObject({
      code: "#1",
      stage: "DESARROLLO",
      status: "Pendiente aprobación",
      changesSummary: { files: 1, additions: 2, deletions: 0 },
    });

    const approved = await tasks.act(admin, board.tasks[0].id, { action: "approve" }, null);
    expect(approved).toMatchObject({ stage: "COMPLETADO", status: "Aprobada" });
    expect((await ChangeProposal.findById("c1")).status).toBe("APPROVED");
    const again = await tasks.list();
    expect(again.tasks[0].stage).toBe("COMPLETADO");
  });

  it("creates a task in analysis and records the first handoff", async () => {
    const now = new Date();
    await Project.create({
      _id: "p1",
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: admin.id,
      createdAt: now,
      updatedAt: now,
    });
    const tasks = service();
    const created = await tasks.create(admin, {
      title: "Revisar el informe",
      description: "Debe resumir los hallazgos.",
      agents: ["ANALISTA", "QA"],
      requireApproval: true,
    }, null);
    expect(created).toMatchObject({ code: "#1", stage: "ANALISIS", assignee: "ANALISTA" });
    expect(created.handoffs[0].agent).toBe("ANALISTA");
    const event = await AuditEvent.findOne({ action: "TASK_CREATED" });
    expect(event.detail).toBe("#1");
    await expect(tasks.create({ id: "r1", role: "READONLY", displayName: "Rea" }, {
      title: "Otra",
      description: "No debe crearse.",
      agents: ["ANALISTA"],
    }, null)).rejects.toMatchObject({ code: "forbidden" });
  });
});
