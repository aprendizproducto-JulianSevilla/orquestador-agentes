import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { recordAudit } from "../src/audit/auditService.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { createPanelService } from "../src/panel/panelService.js";
import { Project } from "../src/projects/projectModel.js";
import { QualityAudit } from "../src/quality/qualityService.js";
import { Scan } from "../src/scans/scanModel.js";
import { createApp } from "../src/app.js";
import { clearDb, createUser, login, startMongo, stopMongo, testConfig } from "./helpers.js";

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

describe("panel service", () => {
  it("counts scans, the latest quality score, and recent audit events", async () => {
    const now = new Date();
    await Project.create({
      _id: "p1",
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: "u1",
      createdAt: now,
      updatedAt: now,
    });
    await Scan.create({
      _id: "s1",
      projectId: "p1",
      status: "COMPLETED",
      percent: 100,
      filesRead: 2,
      filesSkipped: 0,
      startedAt: new Date(now.getTime() - 120000),
      finishedAt: now,
    });
    await Scan.create({
      _id: "s2",
      projectId: "p1",
      status: "RUNNING",
      percent: 40,
      filesRead: 0,
      filesSkipped: 0,
      stage: "reading",
      startedAt: now,
    });
    await QualityAudit.create({
      _id: "q1",
      projectId: "p1",
      scanId: "s1",
      score: 80,
      highCount: 0,
      mediumCount: 1,
      lowCount: 2,
      findings: [],
      createdAt: now,
    });
    await ChangeProposal.create({
      _id: "c1",
      projectId: "p1",
      auditId: "q1",
      path: "src/Widget.js",
      kind: "MISSING_TEST",
      severity: "MEDIUM",
      title: "Añadir prueba",
      description: "Falta la prueba.",
      patch: "diff",
      status: "PENDING",
      workBranch: "fix/qa-aaaaaaaaaaaa",
      createdAt: now,
      updatedAt: now,
    });
    await recordAudit("u1", "SCAN_COMPLETED", "scan", "s1", "files=2", null);

    const summary = await createPanelService().summary(now);
    expect(summary.project).toMatchObject({ owner: "acme", name: "widget", branch: "main" });
    expect(summary.kpis).toMatchObject({
      activeExecutions: 1,
      completedToday: 1,
      qaApproval: 80,
      meanCycleMinutes: 2,
    });
    expect(summary.agents.map((agent) => agent.task)).toEqual([
      "Escaneando el repositorio",
      "Hay propuestas pendientes",
      "Auditoría registrada",
    ]);
    expect(summary.agents[2]).toMatchObject({ percent: 80, queue: 3 });
    expect(summary.activity[0].label).toBe("Escaneo completado");
  });

  it("returns an empty summary over HTTP when nothing is stored", async () => {
    const app = createApp({ config: testConfig() });
    await createUser({ email: "ada@example.com", role: "MEMBER" });
    const { agent } = await login(app, "ada@example.com");
    const response = await agent.get("/api/panel");
    expect(response.status).toBe(200);
    expect(response.body.project).toBeUndefined();
    expect(response.body.kpis.activeExecutions).toBe(0);
    expect(response.body.kpis.qaApproval).toBeUndefined();
    expect(response.body.agents).toHaveLength(3);
    expect(response.body.activity.some((item) => item.label === "Inicio de sesión")).toBe(true);
  });
});
