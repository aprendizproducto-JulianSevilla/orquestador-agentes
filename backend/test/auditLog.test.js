import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { recordAudit } from "../src/audit/auditService.js";
import { queryAuditLog } from "../src/audit/auditLog.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { Scan } from "../src/scans/scanModel.js";
import { clearDb, startMongo, stopMongo } from "./helpers.js";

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

describe("audit log", () => {
  it("filters by level and estimates minutes from scans and decisions", async () => {
    const now = new Date();
    await recordAudit("u1", "SCAN_COMPLETED", "scan", "s1", "files=2", null);
    await recordAudit("u1", "SCAN_FAILED", "scan", "s2", "clone_failed", null);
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
      status: "APPROVED",
      workBranch: "fix/qa-aaaaaaaaaaaa",
      decidedAt: now,
      createdAt: new Date(now.getTime() - 60000),
      updatedAt: now,
    });

    const errors = await queryAuditLog({ level: "ERROR" });
    expect(errors.events.map((event) => event.label)).toEqual(["Escaneo fallido"]);
    expect(errors.timeByAgent.ANALISTA).toBe(2);
    expect(errors.timeByAgent.DESARROLLADOR).toBe(1);

    const found = await queryAuditLog({ q: "fallido", agent: "ANALISTA" });
    expect(found.events).toHaveLength(1);
    expect(found.events[0].agent).toBe("ANALISTA");
  });
});
