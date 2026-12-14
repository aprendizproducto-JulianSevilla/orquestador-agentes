import crypto from "node:crypto";
import fs from "node:fs/promises";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { createDeveloperService, workBranchName } from "../src/developer/developerService.js";
import { Project } from "../src/projects/projectModel.js";
import { QualityAudit } from "../src/quality/qualityService.js";
import { clearDb, createUser, startMongo, stopMongo } from "./helpers.js";

const TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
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

function actor(user, role = "ADMIN") {
  return { id: user._id, role };
}

async function seedProject(userId, { token = null } = {}) {
  const projectId = crypto.randomUUID();
  const now = new Date();
  const sealed = token ? createTokenCipher(TOKEN_KEY).seal(projectId, token) : {};
  await Project.create({
    _id: projectId,
    owner: "acme",
    name: "widget",
    repositoryUrl: "https://github.com/acme/widget",
    branch: "main",
    tokenIv: sealed.iv,
    tokenCiphertext: sealed.ciphertext,
    createdBy: userId,
    createdAt: now,
    updatedAt: now,
  });
  return projectId;
}

async function seedAudit(projectId) {
  await QualityAudit.create({
    _id: crypto.randomUUID(),
    projectId,
    scanId: crypto.randomUUID(),
    score: 97,
    highCount: 0,
    mediumCount: 1,
    lowCount: 0,
    findings: [{
      path: "src/Widget.js",
      severity: "MEDIUM",
      kind: "MISSING_TEST",
      detail: "No hay una prueba automatizada correspondiente.",
    }],
    createdAt: new Date(),
  });
}

describe("developer service", () => {
  it("names a work branch that is not the base branch", () => {
    const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    expect(workBranchName(id, "main")).toBe("fix/qa-aaaaaaaabbbb");
    expect(workBranchName(id, "fix/qa-aaaaaaaabbbb")).toBe("agent/dev-aaaaaaaabbbb");
  });

  it("generates a proposal once and refuses a reader or a missing audit", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const reader = await createUser({ email: "reader@example.com", role: "READONLY" });
    const projectId = await seedProject(user._id);
    const service = createDeveloperService({ cipher: createTokenCipher(null), publisher: async () => {} });
    await expect(service.generate(actor(user), projectId, "127.0.0.1")).rejects.toMatchObject({
      code: "quality_audit_required",
    });
    await seedAudit(projectId);
    await expect(service.generate(actor(reader, "READONLY"), projectId, "127.0.0.1")).rejects.toMatchObject({
      code: "forbidden",
    });
    const first = await service.generate(actor(user), projectId, "127.0.0.1");
    expect(first.created).toBe(true);
    expect(first.proposals).toHaveLength(1);
    expect(first.proposals[0].status).toBe("PENDING");
    expect(first.proposals[0].workBranch.startsWith("fix/qa-")).toBe(true);
    const second = await service.generate(actor(user), projectId, "127.0.0.1");
    expect(second.created).toBe(false);
    expect(second.proposals).toHaveLength(1);
  });

  it("applies an approved proposal without publishing when the project has no token", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    await seedAudit(projectId);
    const calls = [];
    const service = createDeveloperService({
      cipher: createTokenCipher(null),
      publisher: async (input) => {
        calls.push(input.workBranch);
      },
    });
    const generated = await service.generate(actor(user), projectId, null);
    const proposalId = generated.proposals[0].id;
    await expect(service.apply(actor(user), projectId, proposalId, null)).rejects.toMatchObject({
      code: "invalid_transition",
    });
    const approved = await service.decide(actor(user), projectId, proposalId, { status: "APPROVED" }, "127.0.0.1");
    expect(approved.status).toBe("APPROVED");
    const applied = await service.apply(actor(user), projectId, proposalId, "127.0.0.1");
    expect(applied.status).toBe("APPLIED");
    expect(calls).toEqual([]);
  });

  it("publishes only the work branch when a token is stored", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id, { token: "ghp_test" });
    await seedAudit(projectId);
    const seen = [];
    const service = createDeveloperService({
      cipher: createTokenCipher(TOKEN_KEY),
      publisher: async (input) => {
        const stat = await fs.stat(input.directory);
        seen.push({ branch: input.workBranch, directory: stat.isDirectory(), token: input.token });
      },
    });
    const generated = await service.generate(actor(user), projectId, null);
    const proposalId = generated.proposals[0].id;
    await service.decide(actor(user), projectId, proposalId, { status: "APPROVED" }, null);
    const applied = await service.apply(actor(user), projectId, proposalId, "127.0.0.1");
    expect(applied.status).toBe("APPLIED");
    expect(seen).toHaveLength(1);
    expect(seen[0].branch).toBe(applied.workBranch);
    expect(seen[0].branch.startsWith("fix/qa-")).toBe(true);
    expect(seen[0].directory).toBe(true);
    expect(seen[0].token).toBe("ghp_test");
    await service.discardProject(projectId);
    expect(await ChangeProposal.countDocuments({ projectId })).toBe(0);
  });
});
