import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuditEvent } from "../src/audit/auditService.js";
import { authenticateGitHub, loginWithPassword, newState, publicOAuthCode } from "../src/auth/authService.js";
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

function http() {
  return {
    req: { ipAddress: "10.0.0.8" },
    res: { cookie() {} },
  };
}

describe("auth service", () => {
  it("opens a session for an active password", async () => {
    const user = await createUser({ email: "admin@example.com", role: "ADMIN" });
    const { req, res } = http();
    const current = await loginWithPassword(req, res, "Admin@Example.com", "password-ok-12");
    expect(current.email).toBe("admin@example.com");
    expect(current.role).toBe("ADMIN");
    expect(req.user.id).toBe(user._id);
    const audit = await AuditEvent.findOne({ action: "LOGIN_SUCCESS" });
    expect(audit.detail).toBe("password");
  });

  it("rejects an unknown password and an inactive account", async () => {
    await createUser({ email: "member@example.com", role: "MEMBER" });
    await createUser({ email: "off@example.com", status: "DISABLED" });
    const unknown = http();
    await expect(loginWithPassword(unknown.req, unknown.res, "missing@example.com", "password-ok-12")).rejects.toMatchObject({
      code: "authentication_failed",
    });
    const wrong = http();
    await expect(loginWithPassword(wrong.req, wrong.res, "member@example.com", "not-the-password")).rejects.toMatchObject({
      code: "authentication_failed",
    });
    const inactive = http();
    await expect(loginWithPassword(inactive.req, inactive.res, "off@example.com", "password-ok-12")).rejects.toMatchObject({
      code: "authentication_failed",
    });
    const failures = await AuditEvent.find({ action: "LOGIN_FAILURE" });
    expect(failures.map((event) => event.detail).sort()).toEqual(["inactive", "rejected", "rejected"]);
  });

  it("links GitHub to an invited email and refuses everyone else", async () => {
    const user = await createUser({ email: "member@example.com", role: "MEMBER" });
    const linked = await authenticateGitHub({
      githubId: "42",
      githubLogin: "member",
      email: "member@example.com",
      ipAddress: "10.0.0.8",
    });
    expect(linked.ok).toBe(true);
    expect(linked.user.githubId).toBe("42");
    expect(user.email).toBe("member@example.com");

    const missing = await authenticateGitHub({
      githubId: "99",
      githubLogin: "stranger",
      email: "stranger@example.com",
      ipAddress: "10.0.0.8",
    });
    expect(missing).toEqual({ ok: false, code: "not_invited" });
    const denied = await AuditEvent.findOne({ action: "LOGIN_DENIED", detail: "not_invited" });
    expect(denied).toBeTruthy();
  });

  it("publishes only known OAuth codes and mints a state", () => {
    expect(publicOAuthCode("not_invited")).toBe("not_invited");
    expect(publicOAuthCode("inactive")).toBe("inactive");
    expect(publicOAuthCode("other")).toBe("oauth");
    const state = newState();
    expect(state).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(newState()).not.toBe(state);
  });
});
