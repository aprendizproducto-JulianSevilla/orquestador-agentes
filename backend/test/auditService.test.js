import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { AuditEvent, recordAudit } from "../src/audit/auditService.js";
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

describe("audit service", () => {
  it("stores a short detail and omits an empty one", async () => {
    await recordAudit("actor-1", "PROJECT_CREATED", "project", "project-1", "acme/widget", "127.0.0.1");
    await recordAudit("actor-1", "LOGIN_SUCCESS", "session", "actor-1", "   ", null);

    const events = await AuditEvent.find().sort({ createdAt: 1 });
    expect(events).toHaveLength(2);
    expect(events[0].detail).toBe("acme/widget");
    expect(events[0].ipAddress).toBe("127.0.0.1");
    expect(events[1].detail).toBeUndefined();
    expect(events[1].ipAddress).toBeUndefined();
  });

  it("replaces a detail that is longer than 80 characters", async () => {
    await recordAudit("actor-1", "PROJECT_CREATED", "project", "project-1", "x".repeat(81), "127.0.0.1");
    const event = await AuditEvent.findOne();
    expect(event.detail).toBe("rejected_detail");
    expect(event.detail).not.toContain("x".repeat(81));
  });
});
