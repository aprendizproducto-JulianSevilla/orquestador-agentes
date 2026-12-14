import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { AuditEvent } from "../src/audit/auditService.js";
import { Project } from "../src/projects/projectModel.js";
import { Scan } from "../src/scans/scanModel.js";
import { authed, clearDb, createUser, login, startMongo, stopMongo, testConfig, waitForScan } from "./helpers.js";

const TOKEN_KEY = Buffer.alloc(32, 9).toString("base64");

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

function buildApp(options = {}) {
  return createApp({
    config: testConfig(options.config),
    cloner: options.cloner,
    llm: options.llm,
    fetchImpl: options.fetchImpl,
  });
}

describe("auth", () => {
  it("starts a session and ends it", async () => {
    const app = buildApp();
    await createUser({ email: "admin@example.com", role: "ADMIN", displayName: "Ada" });
    const { agent, response } = await login(app, "admin@example.com");
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ email: "admin@example.com", displayName: "Ada", role: "ADMIN" });

    const me = await agent.get("/api/auth/me");
    expect(me.status).toBe(200);
    expect(me.body.role).toBe("ADMIN");

    const logout = await authed(agent).post("/api/auth/logout");
    expect(logout.status).toBe(204);
    const again = await agent.get("/api/auth/me");
    expect(again.status).toBe(401);
    expect(again.body.code).toBe("unauthenticated");
  });

  it("uses the same message for a bad password and a disabled account", async () => {
    const app = buildApp();
    await createUser({ email: "off@example.com", status: "DISABLED" });
    const disabled = await login(app, "off@example.com");
    expect(disabled.response.status).toBe(401);
    expect(disabled.response.body.code).toBe("authentication_failed");
    const unknown = await login(app, "missing@example.com");
    expect(unknown.response.body.detail).toBe(disabled.response.body.detail);
    const failure = await AuditEvent.findOne({ action: "LOGIN_FAILURE", detail: "inactive" });
    expect(failure).not.toBeNull();
  });

  it("rejects a login without the CSRF cookie", async () => {
    const app = buildApp();
    const response = await request(app).post("/api/auth/login").send({ email: "admin@example.com", password: "password-ok-12" });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("csrf");
  });

  it("reports GitHub as unavailable until both credentials exist", async () => {
    const hidden = await request(buildApp()).get("/api/auth/providers");
    expect(hidden.body).toEqual({ github: false });
    const shown = await request(buildApp({
      config: { github: { clientId: "cid", clientSecret: "secret" } },
    })).get("/api/auth/providers");
    expect(shown.body).toEqual({ github: true });
  });
});

describe("admin seed", () => {
  it("creates the first administrator only when the collection is empty", async () => {
    const app = buildApp({
      config: { admin: { email: "root@example.com", password: "change-me-now", displayName: "Administrador" } },
    });
    await app.locals.context.seedAdmin();
    const seeded = await login(app, "root@example.com", "change-me-now");
    expect(seeded.response.status).toBe(200);
    expect(seeded.response.body.role).toBe("ADMIN");
    await app.locals.context.seedAdmin();
    const events = await AuditEvent.find({ action: "ADMIN_SEEDED" });
    expect(events).toHaveLength(1);
  });

  it("refuses a short administrator password", async () => {
    const app = buildApp({
      config: { admin: { email: "root@example.com", password: "short", displayName: "Administrador" } },
    });
    await expect(app.locals.context.seedAdmin()).rejects.toThrow(/12 characters/);
  });
});

describe("projects, scans, quality, chat and report", () => {
  it("keeps the frontend contracts and deletes the temporary clone", async () => {
    let workspace;
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const app = buildApp({
      config: { tokenKey: TOKEN_KEY },
      cloner: async ({ directory, token }) => {
        workspace = directory;
        expect(token).toBe("ghp_test");
        await gate;
        await fs.mkdir(path.join(directory, "dist"), { recursive: true });
        await fs.writeFile(path.join(directory, "dist", "out.js"), "compiled");
        await fs.writeFile(path.join(directory, ".env"), "TOKEN=1");
        await fs.writeFile(path.join(directory, "README.md"), "# Hola\n// nota\n");
      },
    });
    await createUser({ email: "admin@example.com", role: "ADMIN" });
    await createUser({ email: "member@example.com", role: "MEMBER" });
    await createUser({ email: "reader@example.com", role: "READONLY" });
    const admin = await login(app, "admin@example.com");
    const member = await login(app, "member@example.com");
    const reader = await login(app, "reader@example.com");

    const denied = await authed(member.agent).post("/api/projects").send({
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
    });
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe("forbidden");

    const created = await authed(admin.agent).post("/api/projects").send({
      repositoryUrl: "https://github.com/acme/widget.git",
      branch: "main",
      token: "ghp_test",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      tokenConfigured: true,
    });
    expect(JSON.stringify(created.body)).not.toContain("ghp_test");
    const stored = await Project.findById(created.body.id);
    expect(stored.tokenCiphertext).not.toContain("ghp_test");
    expect(stored.tokenIv).toBeTruthy();

    const projectId = created.body.id;
    const qualityMissing = await admin.agent.get(`/api/projects/${projectId}/quality`);
    expect(qualityMissing.status).toBe(404);
    expect(qualityMissing.body.code).toBe("quality_not_found");
    const chatEarly = await authed(member.agent).post(`/api/projects/${projectId}/chat`).send({
      agent: "QA",
      message: "¿Hay pruebas?",
    });
    expect(chatEarly.status).toBe(409);
    expect(chatEarly.body.code).toBe("chat_not_ready");

    const started = await authed(admin.agent).post(`/api/projects/${projectId}/scans`);
    expect(started.status).toBe(202);
    expect(started.body.status).toBe("RUNNING");
    const conflict = await authed(admin.agent).post(`/api/projects/${projectId}/scans`);
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe("scan_in_progress");
    release();

    const finished = await waitForScan(admin.agent, projectId);
    expect(finished.status).toBe("COMPLETED");
    expect(finished.paths).toEqual(["README.md"]);
    expect(finished.filesSkipped).toBe(2);
    await waitUntilGone(workspace);

    const events = await admin.agent.get(`/api/projects/${projectId}/scans/${finished.id}/events`);
    expect(events.status).toBe(200);
    expect(events.headers["content-type"]).toContain("text/event-stream");
    expect(events.text).toContain("event: completed");
    expect(events.text).toContain("README.md");

    const history = await admin.agent.get(`/api/projects/${projectId}/scans`);
    expect(history.body).toHaveLength(1);
    expect(history.body[0]).not.toHaveProperty("paths");

    const quality = await admin.agent.get(`/api/projects/${projectId}/quality`);
    expect(quality.status).toBe(200);
    expect(quality.body.score).toBe(100);
    expect(quality.body.scanId).toBe(finished.id);

    const readerChat = await authed(reader.agent).post(`/api/projects/${projectId}/chat`).send({
      agent: "ANALYST",
      message: "resume README",
    });
    expect(readerChat.status).toBe(403);

    const posted = await authed(member.agent).post(`/api/projects/${projectId}/chat`).send({
      agent: "DEVELOPER",
      message: "explica README",
    });
    expect(posted.status).toBe(201);
    expect(posted.body.role).toBe("ASSISTANT");
    expect(posted.body.agent).toBe("DEVELOPER");
    expect(posted.body.citations).toEqual([{ path: "README.md", line: 1 }]);
    expect(posted.body.content).toContain("README.md:1");
    expect(posted.body.content).toContain("No escribo en main.");

    const messages = await member.agent.get(`/api/projects/${projectId}/chat`);
    expect(messages.body).toHaveLength(2);
    expect(messages.body[0].role).toBe("USER");

    const report = await reader.agent.get(`/api/projects/${projectId}/report`);
    expect(report.status).toBe(200);
    expect(report.body.overallPercent).toBe(50);
    expect(report.body.areas.map((area) => area.id)).toEqual(["ANALYSIS", "DEVELOPMENT", "QA"]);
    expect(report.body.areas[1]).toMatchObject({ label: "Desarrollo", percent: 0, weightPercent: 50 });

    const markdown = await reader.agent.get(`/api/projects/${projectId}/report/markdown`);
    expect(markdown.status).toBe(200);
    expect(markdown.headers["content-type"]).toContain("text/markdown");
    expect(markdown.headers["content-disposition"]).toContain('filename="informe-acme-widget.md"');
    expect(markdown.text).toContain("# Informe de acme/widget");
    expect(markdown.text).toContain("50 %");

    const pdf = await reader.agent.get(`/api/projects/${projectId}/report/pdf`);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toContain("application/pdf");
    expect(pdf.headers["content-disposition"]).toContain('filename="informe-acme-widget.pdf"');
    expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");

    const exported = await AuditEvent.find({ action: "REPORT_EXPORTED" });
    expect(exported.map((event) => event.detail).sort()).toEqual(["format=markdown", "format=pdf"]);
    expect(JSON.stringify(exported)).not.toContain("# Informe");

    const removed = await authed(admin.agent).delete(`/api/projects/${projectId}`);
    expect(removed.status).toBe(204);
    const missing = await admin.agent.get(`/api/projects/${projectId}/scans/latest`);
    expect(missing.status).toBe(404);
    expect(await Scan.countDocuments({ projectId })).toBe(0);
  });

  it("rejects a repository token when the server key is missing", async () => {
    const app = buildApp();
    await createUser({ email: "admin@example.com" });
    const { agent } = await login(app, "admin@example.com");
    const response = await authed(agent).post("/api/projects").send({
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      token: "ghp_test",
    });
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("token_key_missing");
  });

  it("drops citations that are not on line 1 of a scanned path", async () => {
    const app = buildApp({
      llm: {
        complete: () => ({
          content: "respuesta",
          citations: [
            { path: "missing.js", line: 1 },
            { path: "README.md", line: 4 },
            { path: "README.md", line: 1 },
          ],
        }),
      },
    });
    await createUser({ email: "member@example.com", role: "MEMBER" });
    const projectId = crypto.randomUUID();
    const now = new Date();
    await Project.create({
      _id: projectId,
      owner: "acme",
      name: "widget",
      repositoryUrl: "https://github.com/acme/widget",
      branch: "main",
      createdBy: "user",
      createdAt: now,
      updatedAt: now,
    });
    await Scan.create({
      _id: crypto.randomUUID(),
      projectId,
      status: "COMPLETED",
      percent: 100,
      filesRead: 1,
      filesSkipped: 0,
      paths: ["README.md"],
      stage: "completed",
      startedAt: now,
      finishedAt: now,
    });
    const { agent } = await login(app, "member@example.com");
    const response = await authed(agent).post(`/api/projects/${projectId}/chat`).send({
      agent: "ANALYST",
      message: "resume",
    });
    expect(response.status).toBe(201);
    expect(response.body.citations).toEqual([{ path: "README.md", line: 1 }]);
  });
});

describe("GitHub login", () => {
  it("links an invited account and does not keep the access token", async () => {
    await createUser({ email: "ada@example.com", role: "MEMBER", displayName: "Ada" });
    const app = buildApp({
      config: { github: { clientId: "cid", clientSecret: "csecret" } },
      fetchImpl: githubFetch({ id: 42, login: "ada", email: null, emails: [{ email: "ada@example.com", primary: true, verified: true }] }),
    });
    const agent = request.agent(app);
    const start = await agent.get("/oauth2/authorization/github").redirects(0);
    expect(start.status).toBe(302);
    const state = new URL(start.headers.location).searchParams.get("state");
    const done = await agent.get(`/login/oauth2/code/github?code=abc&state=${state}`).redirects(0);
    expect(done.status).toBe(302);
    expect(done.headers.location).toBe("/");
    const me = await agent.get("/api/auth/me");
    expect(me.body).toMatchObject({ email: "ada@example.com", role: "MEMBER" });
    const linked = await AuditEvent.findOne({ action: "GITHUB_LINKED" });
    expect(linked).not.toBeNull();
    const dumped = JSON.stringify(await AuditEvent.find());
    expect(dumped).not.toContain("gho_secret");
  });

  it("sends an unknown email back to the login page", async () => {
    const app = buildApp({
      config: { github: { clientId: "cid", clientSecret: "csecret" } },
      fetchImpl: githubFetch({ id: 7, login: "new", email: "new@example.com", emails: [] }),
    });
    const agent = request.agent(app);
    const start = await agent.get("/oauth2/authorization/github").redirects(0);
    const state = new URL(start.headers.location).searchParams.get("state");
    const done = await agent.get(`/login/oauth2/code/github?code=abc&state=${state}`).redirects(0);
    expect(done.status).toBe(302);
    expect(done.headers.location).toBe("/login?error=not_invited");
  });

  it("redirects to the login error when GitHub is not configured", async () => {
    const response = await request(buildApp()).get("/oauth2/authorization/github").redirects(0);
    expect(response.status).toBe(302);
    expect(response.headers.location).toBe("/login?error=oauth");
  });
});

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

function githubFetch(profile) {
  return async (url) => {
    const target = String(url);
    if (target.includes("access_token")) {
      return jsonResponse({ access_token: "gho_secret" });
    }
    if (target.endsWith("/user/emails")) {
      return jsonResponse(profile.emails);
    }
    if (target.endsWith("/user")) {
      return jsonResponse({ id: profile.id, login: profile.login, email: profile.email });
    }
    throw new Error(`Unexpected URL ${target}`);
  };
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}
