import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { Project } from "../src/projects/projectModel.js";
import { createQualityService } from "../src/quality/qualityService.js";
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

describe("quality service", () => {
  it("records the analyzer score and returns the latest audit", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const quality = createQualityService();
    await quality.record(projectId, "scan-1", [
      { path: "src/notes.js", lineCount: 10, commentLineCount: 0, todoLineCount: 0 },
    ]);
    await quality.record(projectId, "scan-2", [
      { path: "credentials.json", lineCount: 2, commentLineCount: 0, todoLineCount: 0 },
    ]);
    const latest = await quality.latest(projectId);
    expect(latest.scanId).toBe("scan-2");
    expect(latest.score).toBe(85);
    expect(latest.highCount).toBe(1);
    expect(latest.findings.map((item) => item.kind)).toEqual(["EXPOSED_CONFIG"]);
    expect(latest.findings[0].path).toBe("credentials.json");
  });

  it("fails when the project or the audit is missing, and discard removes the audit", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const quality = createQualityService();
    await expect(quality.latest(projectId)).rejects.toMatchObject({ code: "quality_not_found" });
    await expect(quality.latest(crypto.randomUUID())).rejects.toMatchObject({ code: "project_not_found" });
    await quality.record(projectId, "scan-1", [
      { path: "src/notes.js", lineCount: 4, commentLineCount: 1, todoLineCount: 0 },
    ]);
    await quality.discardProject(projectId);
    await expect(quality.latest(projectId)).rejects.toMatchObject({ code: "quality_not_found" });
  });
});
