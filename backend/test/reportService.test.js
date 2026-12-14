import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuditEvent } from "../src/audit/auditService.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { Project } from "../src/projects/projectModel.js";
import { QualityAudit } from "../src/quality/qualityService.js";
import { buildReport, downloadReport } from "../src/reports/reportService.js";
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
  return projectId;
}

describe("report service", () => {
  it("weights analysis, development, and QA into the overall percent", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const now = new Date();
    await Scan.create({
      _id: crypto.randomUUID(),
      projectId,
      status: "COMPLETED",
      percent: 100,
      filesRead: 3,
      filesSkipped: 0,
      paths: ["README.md"],
      stage: "completed",
      createdBy: user._id,
      startedAt: now,
      finishedAt: now,
    });
    await QualityAudit.create({
      _id: crypto.randomUUID(),
      projectId,
      scanId: crypto.randomUUID(),
      score: 80,
      highCount: 0,
      mediumCount: 0,
      lowCount: 0,
      findings: [],
      createdAt: now,
    });
    const proposal = {
      projectId,
      auditId: crypto.randomUUID(),
      path: "src/Widget.js",
      severity: "MEDIUM",
      title: "Añadir prueba",
      description: "Falta la prueba.",
      patch: "+test",
      workBranch: "fix/qa-aaaaaaaaaabb",
      createdAt: now,
      updatedAt: now,
    };
    await ChangeProposal.create({ ...proposal, _id: crypto.randomUUID(), kind: "MISSING_TEST", status: "APPROVED" });
    await ChangeProposal.create({ ...proposal, _id: crypto.randomUUID(), kind: "LOW_COMMENTS", path: "src/Other.js", status: "PENDING" });

    const report = await buildReport(projectId);
    expect(report.overallPercent).toBe(70);
    expect(report.areas.map((area) => area.percent)).toEqual([100, 50, 80]);
    expect(report.pending).toContain("Hay 2 propuestas pendientes de decidir o aplicar.");
    expect(report.risks).toContain("No hay riesgos registrados.");
  });

  it("says development has no tasks when there are no proposals", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const report = await buildReport(projectId);
    expect(report.overallPercent).toBe(0);
    expect(report.pending).toContain("El desarrollo todavía no tiene tareas.");
    await expect(buildReport(crypto.randomUUID())).rejects.toMatchObject({ code: "project_not_found" });
  });

  it("exports markdown for a signed-in user and records the export", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const downloaded = await downloadReport({ id: user._id, role: "ADMIN" }, projectId, "md", "127.0.0.1");
    expect(downloaded.filename).toBe("informe-acme-widget.md");
    expect(downloaded.mediaType).toContain("text/markdown");
    expect(downloaded.body.toString("utf8")).toContain("acme/widget");
    const audit = await AuditEvent.findOne({ action: "REPORT_EXPORTED" });
    expect(audit.detail).toBe("format=md");
    await expect(downloadReport(null, projectId, "md", null)).rejects.toMatchObject({ code: "forbidden" });
  });
});
