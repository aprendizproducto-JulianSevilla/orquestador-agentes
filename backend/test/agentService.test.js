import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createAgentService } from "../src/agents/agentService.js";
import { AuditEvent } from "../src/audit/auditService.js";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { Project } from "../src/projects/projectModel.js";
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

describe("agent service", () => {
  it("returns the three roles and saves instructions without revealing a token", async () => {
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
    const agents = createAgentService({ cipher: createTokenCipher(TOKEN_KEY) });
    const initial = await agents.read();
    expect(initial.agents.map((item) => item.role)).toEqual(["ANALISTA", "DESARROLLADOR", "QA"]);
    expect(initial.excludedPatterns).toContain("node_modules");
    expect(initial.project.tokenConfigured).toBe(false);

    const saved = await agents.save(admin, {
      agents: [{
        role: "ANALISTA",
        model: "Modelo de razonamiento",
        instructions: "Resume solo los hallazgos altos.",
        accessLevel: "Solo lectura",
        maxIterations: 2,
      }],
      excludedPatterns: [".git", ".env"],
      token: "ghp_test_value",
    }, null);
    expect(saved.agents[0]).toMatchObject({ instructions: "Resume solo los hallazgos altos.", maxIterations: 2 });
    expect(saved.excludedPatterns).toEqual([".git", ".env"]);
    expect(saved.project.tokenConfigured).toBe(true);
    expect(JSON.stringify(saved)).not.toContain("ghp_test_value");
    const stored = await Project.findById("p1");
    expect(stored.tokenCiphertext).not.toContain("ghp_test_value");
    expect(await AuditEvent.findOne({ action: "AGENT_CONFIG_UPDATED" })).toBeTruthy();
    await expect(agents.save({ id: "m1", role: "MEMBER", displayName: "Mo" }, {
      agents: [],
    }, null)).rejects.toMatchObject({ code: "forbidden" });
  });
});
