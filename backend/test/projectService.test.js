import crypto from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuditEvent } from "../src/audit/auditService.js";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { createProjectService } from "../src/projects/projectService.js";
import { Project } from "../src/projects/projectModel.js";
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

function service(discarded) {
  const discard = (kind) => async (id) => {
    discarded.push(`${kind}:${id}`);
  };
  return createProjectService({
    scans: { discardProject: discard("scans") },
    chat: { discardProject: discard("chat") },
    proposals: { discardProject: discard("proposals") },
    cipher: createTokenCipher(TOKEN_KEY),
  });
}

describe("project service", () => {
  it("stores a token encrypted and never returns it", async () => {
    const admin = await createUser({ email: "admin@example.com" });
    const projects = service([]);
    const created = await projects.connect(
      { id: admin._id, role: "ADMIN" },
      { repositoryUrl: "https://github.com/acme/widget", branch: "main", token: "ghp_secret" },
      "127.0.0.1",
    );
    expect(created.owner).toBe("acme");
    expect(created.name).toBe("widget");
    expect(created.tokenConfigured).toBe(true);
    expect(JSON.stringify(created)).not.toContain("ghp_secret");
    const stored = await Project.findById(created.id);
    expect(stored.tokenCiphertext).toBeTruthy();
    expect(stored.tokenCiphertext).not.toContain("ghp_secret");
    const listed = await projects.list();
    expect(listed.map((item) => item.id)).toEqual([created.id]);
    const audit = await AuditEvent.findOne({ action: "PROJECT_CREATED" });
    expect(audit.detail).toBe("acme/widget");
  });

  it("rejects a member and an invalid repository", async () => {
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    const projects = service([]);
    await expect(projects.connect(
      { id: member._id, role: "MEMBER" },
      { repositoryUrl: "https://github.com/acme/widget", branch: "main", token: "" },
      null,
    )).rejects.toMatchObject({ code: "forbidden" });
    const admin = { id: member._id, role: "ADMIN" };
    await expect(projects.connect(admin, { repositoryUrl: "", branch: "", token: "" }, null)).rejects.toMatchObject({
      code: "validation_error",
    });
    await expect(projects.connect(admin, { repositoryUrl: "https://example.com/acme/widget", branch: "main" }, null)).rejects.toMatchObject({
      code: "invalid_repository",
    });
  });

  it("discards related data when a project is deleted", async () => {
    const admin = await createUser({ email: "admin@example.com" });
    const discarded = [];
    const projects = service(discarded);
    const created = await projects.connect(
      { id: admin._id, role: "ADMIN" },
      { repositoryUrl: "https://github.com/acme/widget", branch: "develop" },
      null,
    );
    await projects.delete({ id: admin._id, role: "ADMIN" }, created.id, "127.0.0.1");
    expect(discarded).toEqual([
      `scans:${created.id}`,
      `chat:${created.id}`,
      `proposals:${created.id}`,
    ]);
    expect(await Project.findById(created.id)).toBeNull();
    await expect(projects.delete({ id: admin._id, role: "ADMIN" }, crypto.randomUUID(), null)).rejects.toMatchObject({
      code: "project_not_found",
    });
  });
});
