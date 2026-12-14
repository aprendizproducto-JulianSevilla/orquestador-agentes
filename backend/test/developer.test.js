import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { AuditEvent } from "../src/audit/auditService.js";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { assertSafeWorkBranch, publishProposalBranch } from "../src/developer/branchPublisher.js";
import { ChangeProposal } from "../src/developer/changeProposalModel.js";
import { workBranchName } from "../src/developer/developerService.js";
import { applyProposalFiles } from "../src/developer/patches.js";
import { Project } from "../src/projects/projectModel.js";
import { QualityAudit } from "../src/quality/qualityService.js";
import { authed, clearDb, createUser, login, startMongo, stopMongo, testConfig } from "./helpers.js";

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

describe("developer proposals", () => {
  it("returns 409 when the project has no quality audit", async () => {
    const publisher = async () => {
      throw new Error("publisher should stay idle");
    };
    const app = buildApp({ publisher });
    const { projectId, member } = await seedProject(app);
    const response = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("quality_audit_required");
    expect(await ChangeProposal.countDocuments({ projectId })).toBe(0);
  });

  it("generates proposals from the latest audit and keeps them on a second call", async () => {
    const app = buildApp();
    const { projectId, member } = await seedProject(app);
    await seedAudit(projectId);

    const created = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(created.status).toBe(201);
    expect(created.body).toHaveLength(4);
    expect(created.body[0].kind).toBe("EXPOSED_CONFIG");
    expect(created.body.map((item) => item.status)).toEqual(["PENDING", "PENDING", "PENDING", "PENDING"]);
    for (const proposal of created.body) {
      expect(proposal.workBranch).toMatch(/^fix\/qa-[0-9a-f]{12}$/);
      expect(proposal.workBranch).not.toBe("main");
      expect(proposal.patch.length).toBeLessThan(4000);
    }
    const missing = created.body.find((item) => item.kind === "MISSING_TEST");
    expect(missing.path).toBe("src/Widget.js");
    expect(missing.patch).toContain("src/Widget.test.js");
    expect(missing.severity).toBe("MEDIUM");
    const exposed = created.body.find((item) => item.kind === "EXPOSED_CONFIG");
    expect(exposed.patch).toContain("+secrets.yml");
    expect(JSON.stringify(created.body)).not.toContain("ghp_");

    const listed = await member.agent.get(`/api/projects/${projectId}/proposals`);
    expect(listed.status).toBe(200);
    expect(listed.body.map((item) => item.id)).toEqual(created.body.map((item) => item.id));

    const repeated = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(repeated.status).toBe(200);
    expect(repeated.body).toHaveLength(4);
    expect(await AuditEvent.countDocuments({ action: "PROPOSALS_GENERATED", resourceId: projectId })).toBe(1);

    await QualityAudit.create({
      _id: crypto.randomUUID(),
      projectId,
      scanId: crypto.randomUUID(),
      score: 80,
      highCount: 0,
      mediumCount: 0,
      lowCount: 1,
      findings: [{
        path: "src/Other.js",
        severity: "LOW",
        kind: "LOW_COMMENTS",
        detail: "Menos del 5 % de las líneas son comentarios.",
      }],
      createdAt: new Date(Date.now() + 1000),
    });
    const newer = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(newer.status).toBe(201);
    expect(newer.body).toHaveLength(5);
    expect(newer.body[0]).toMatchObject({ path: "src/Other.js", kind: "LOW_COMMENTS" });
  });

  it("blocks a read-only user from generating, deciding and applying", async () => {
    const app = buildApp();
    const { projectId, member } = await seedProject(app);
    await seedAudit(projectId);
    await createUser({ email: "reader@example.com", role: "READONLY" });
    const reader = await login(app, "reader@example.com");
    const created = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    const proposalId = created.body[0].id;

    const visible = await reader.agent.get(`/api/projects/${projectId}/proposals`);
    expect(visible.status).toBe(200);
    expect(visible.body).toHaveLength(4);

    const generate = await authed(reader.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(generate.status).toBe(403);
    const decide = await authed(reader.agent).patch(`/api/projects/${projectId}/proposals/${proposalId}`).send({ status: "APPROVED" });
    expect(decide.status).toBe(403);
    const apply = await authed(reader.agent).post(`/api/projects/${projectId}/proposals/${proposalId}/apply`);
    expect(apply.status).toBe(403);
    expect(await ChangeProposal.findById(proposalId)).toMatchObject({ status: "PENDING" });
  });

  it("marks an approved proposal as applied without a token and without publishing", async () => {
    const calls = [];
    const app = buildApp({
      publisher: async () => {
        calls.push("publish");
      },
    });
    const { projectId, member } = await seedProject(app);
    await seedAudit(projectId);
    const created = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    const proposal = created.body.find((item) => item.kind === "MISSING_TEST");

    const early = await authed(member.agent).post(`/api/projects/${projectId}/proposals/${proposal.id}/apply`);
    expect(early.status).toBe(409);
    expect(early.body.code).toBe("invalid_transition");

    const approved = await authed(member.agent).patch(`/api/projects/${projectId}/proposals/${proposal.id}`).send({ status: "APPROVED" });
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe("APPROVED");

    const applied = await authed(member.agent).post(`/api/projects/${projectId}/proposals/${proposal.id}/apply`);
    expect(applied.status).toBe(200);
    expect(applied.body.status).toBe("APPLIED");
    expect(applied.body.workBranch).toMatch(/^fix\/qa-[0-9a-f]{12}$/);
    expect(applied.body.workBranch).not.toBe("main");
    expect(calls).toEqual([]);

    const audited = await AuditEvent.find({ resourceId: proposal.id }).sort({ createdAt: 1 });
    expect(audited.map((event) => event.action)).toEqual(["PROPOSAL_APPROVED", "PROPOSAL_APPLIED"]);
    expect(audited[1].detail).toBe(`branch=${applied.body.workBranch}`);
  });

  it("refuses to publish main or the configured base branch", async () => {
    const calls = [];
    const app = buildApp({
      publisher: async () => {
        calls.push("publish");
      },
    });
    const { projectId, member } = await seedProject(app, { branch: "release" });
    const mainProposal = await seedStoredProposal(projectId, { workBranch: "main", path: "src/Main.js" });
    const baseProposal = await seedStoredProposal(projectId, { workBranch: "release", path: "src/Release.js", kind: "LARGE_FILE" });
    const titledMain = await seedStoredProposal(projectId, { workBranch: "Main", path: "src/Titled.js", kind: "TODOS" });

    for (const proposal of [mainProposal, baseProposal, titledMain]) {
      const response = await authed(member.agent).post(`/api/projects/${projectId}/proposals/${proposal._id}/apply`);
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("unsafe_branch");
      expect(await ChangeProposal.findById(proposal._id)).toMatchObject({ status: "APPROVED" });
    }
    expect(calls).toEqual([]);
  });

  it("publishes on a safe branch and deletes the temporary directory", async () => {
    let directory = null;
    const app = buildApp({
      publisher: async (input) => {
        directory = input.directory;
        expect(input.workBranch).not.toBe("main");
        expect(input.workBranch).not.toBe(input.baseBranch);
        expect(input.workBranch.toLowerCase()).not.toBe("main");
        expect(input.token).toBe("ghp_test");
        await fs.writeFile(path.join(input.directory, "marker.txt"), "ok");
      },
      config: { tokenKey: TOKEN_KEY },
    });
    const { projectId, member } = await seedProject(app, { token: "ghp_test" });
    await seedAudit(projectId);
    const created = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    const proposal = created.body.find((item) => item.kind === "TODOS");
    await authed(member.agent).patch(`/api/projects/${projectId}/proposals/${proposal.id}`).send({ status: "APPROVED" });

    const applied = await authed(member.agent).post(`/api/projects/${projectId}/proposals/${proposal.id}/apply`);
    expect(applied.status).toBe(200);
    expect(applied.body.status).toBe("APPLIED");
    expect(directory).toBeTruthy();
    expect(directory).toContain("orquestador-dev-");
    await waitUntilGone(directory);

    const audited = await AuditEvent.findOne({ action: "PROPOSAL_APPLIED", resourceId: proposal.id });
    expect(audited.detail).toBe(`branch=${applied.body.workBranch}`);
    expect(audited.detail).not.toContain("ghp_test");
  });

  it("counts approved and applied proposals in the development area", async () => {
    const app = buildApp({
      publisher: async () => {
        throw new Error("publisher should stay idle");
      },
    });
    const { projectId, member } = await seedProject(app);
    await seedAudit(projectId, { score: 70, highCount: 1, mediumCount: 2, lowCount: 1 });
    const created = await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    const [first, second] = created.body;
    await authed(member.agent).patch(`/api/projects/${projectId}/proposals/${first.id}`).send({ status: "APPROVED" });
    await authed(member.agent).patch(`/api/projects/${projectId}/proposals/${second.id}`).send({ status: "APPROVED" });
    await authed(member.agent).post(`/api/projects/${projectId}/proposals/${first.id}/apply`);

    const report = await member.agent.get(`/api/projects/${projectId}/report`);
    expect(report.status).toBe(200);
    expect(report.body.areas.map((area) => area.id)).toEqual(["ANALYSIS", "DEVELOPMENT", "QA"]);
    expect(report.body.areas[0]).toMatchObject({ weightPercent: 25, percent: 0 });
    expect(report.body.areas[1]).toMatchObject({ label: "Desarrollo", weightPercent: 50, percent: 50 });
    expect(report.body.areas[2]).toMatchObject({ weightPercent: 25, percent: 70 });
    expect(report.body.overallPercent).toBe(42);
    expect(report.body.pending).toContain("Hay 3 propuestas pendientes de decidir o aplicar.");
    expect(report.body.pending).not.toContain("El desarrollo todavía no tiene tareas.");
    expect(report.body.done).toContain("1 propuesta aplicada en una rama segura.");
  });

  it("deletes proposals together with the project", async () => {
    const app = buildApp();
    await createUser({ email: "admin@example.com", role: "ADMIN" });
    const admin = await login(app, "admin@example.com");
    const { projectId, member } = await seedProject(app);
    await seedAudit(projectId);
    await authed(member.agent).post(`/api/projects/${projectId}/proposals/generate`);
    expect(await ChangeProposal.countDocuments({ projectId })).toBe(4);

    const removed = await authed(admin.agent).delete(`/api/projects/${projectId}`);
    expect(removed.status).toBe(204);
    expect(await ChangeProposal.countDocuments({ projectId })).toBe(0);
  });
});

describe("safe branches and local patches", () => {
  it("names a working branch and refuses main before cloning", async () => {
    const id = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
    expect(workBranchName(id, "main")).toBe("fix/qa-aaaaaaaabbbb");
    expect(workBranchName(id, "fix/qa-aaaaaaaabbbb")).toBe("agent/dev-aaaaaaaabbbb");
    expect(() => assertSafeWorkBranch("main", "develop")).toThrowError(expect.objectContaining({ code: "unsafe_branch" }));
    expect(() => assertSafeWorkBranch("develop", "develop")).toThrowError(expect.objectContaining({ code: "unsafe_branch" }));

    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-dev-guard-"));
    try {
      await expect(publishProposalBranch({
        directory,
        repositoryUrl: "https://github.com/acme/widget.git",
        baseBranch: "develop",
        workBranch: "main",
        token: "ghp_test",
        proposal: {
          id,
          path: "src/Widget.js",
          kind: "MISSING_TEST",
          title: "Añadir prueba",
          description: "Falta la prueba.",
        },
      })).rejects.toMatchObject({ code: "unsafe_branch" });
      expect(await fs.readdir(directory)).toEqual([]);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });

  it("writes the suggested change inside a temporary directory and removes only todo lines", async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-dev-patch-"));
    try {
      await fs.mkdir(path.join(directory, "src"));
      await fs.writeFile(
        path.join(directory, "src", "Widget.js"),
        "const value = 1;\n// TODO: remove me\nconst keep = value;\nconst labeled = 1; // TODO: keep this line\n",
      );
      await fs.writeFile(path.join(directory, ".gitignore"), "node_modules\n");

      const stripped = await applyProposalFiles(directory, {
        id: "11111111-1111-4111-8111-111111111111",
        path: "src/Widget.js",
        kind: "TODOS",
        title: "Limpiar TODO en src/Widget.js",
        description: "Contiene 2 líneas con TODO o FIXME.",
      });
      expect(stripped).toEqual(["src/Widget.js"]);
      const source = await fs.readFile(path.join(directory, "src", "Widget.js"), "utf8");
      expect(source).toContain("const value = 1;");
      expect(source).toContain("const keep = value;");
      expect(source).toContain("TODO: keep this line");
      expect(source).not.toContain("TODO: remove me");

      const ignored = await applyProposalFiles(directory, {
        id: "22222222-2222-4222-8222-222222222222",
        path: "secrets.yml",
        kind: "EXPOSED_CONFIG",
        title: "Ignorar secrets.yml",
        description: "El nombre parece configuración expuesta.",
      });
      expect(ignored).toEqual([".gitignore"]);
      const gitignore = await fs.readFile(path.join(directory, ".gitignore"), "utf8");
      expect(gitignore).toBe("node_modules\nsecrets.yml\n");

      const testFile = await applyProposalFiles(directory, {
        id: "33333333-3333-4333-8333-333333333333",
        path: "src/Widget.js",
        kind: "MISSING_TEST",
        title: "Añadir prueba para src/Widget.js",
        description: "No hay una prueba automatizada correspondiente.",
      });
      expect(testFile).toEqual(["src/Widget.test.js"]);
      const testSource = await fs.readFile(path.join(directory, "src", "Widget.test.js"), "utf8");
      expect(testSource).toContain("test(\"pending\"");
      expect(testSource).not.toContain("const value = 1;");
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});

function buildApp(options = {}) {
  return createApp({
    config: testConfig(options.config),
    publisher: options.publisher,
  });
}

async function seedProject(app, { branch = "main", token = null } = {}) {
  await createUser({ email: "member@example.com", role: "MEMBER" });
  const member = await login(app, "member@example.com");
  const projectId = crypto.randomUUID();
  const now = new Date();
  const sealed = token ? createTokenCipher(TOKEN_KEY).seal(projectId, token) : null;
  await Project.create({
    _id: projectId,
    owner: "acme",
    name: "widget",
    repositoryUrl: "https://github.com/acme/widget",
    branch,
    tokenIv: sealed?.iv,
    tokenCiphertext: sealed?.ciphertext,
    createdBy: "member",
    createdAt: now,
    updatedAt: now,
  });
  return { projectId, member };
}

async function seedAudit(projectId, counts = {}) {
  await QualityAudit.create({
    _id: crypto.randomUUID(),
    projectId,
    scanId: crypto.randomUUID(),
    score: counts.score ?? 70,
    highCount: counts.highCount ?? 1,
    mediumCount: counts.mediumCount ?? 2,
    lowCount: counts.lowCount ?? 1,
    findings: [
      { path: "src/Widget.js", severity: "MEDIUM", kind: "MISSING_TEST", detail: "No hay una prueba automatizada correspondiente." },
      { path: "src/Widget.js", severity: "MEDIUM", kind: "LARGE_FILE", detail: "Tiene 400 líneas." },
      { path: "src/Widget.js", severity: "LOW", kind: "TODOS", detail: "Contiene 2 líneas con TODO o FIXME." },
      { path: "secrets.yml", severity: "HIGH", kind: "EXPOSED_CONFIG", detail: "El nombre parece configuración expuesta." },
    ],
    createdAt: new Date(),
  });
}

async function seedStoredProposal(projectId, overrides) {
  const id = crypto.randomUUID();
  const now = new Date();
  return ChangeProposal.create({
    _id: id,
    projectId,
    auditId: crypto.randomUUID(),
    path: "src/Widget.js",
    kind: "MISSING_TEST",
    severity: "MEDIUM",
    title: "Añadir prueba",
    description: "Falta la prueba.",
    patch: "+test\n",
    status: "APPROVED",
    workBranch: "fix/qa-abc123abc123",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

async function waitUntilGone(directory) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      await fs.access(directory);
    } catch {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
  throw new Error("temporary workspace was not deleted");
}
