import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { authed, clearDb, createUser, login, startMongo, stopMongo, testConfig } from "./helpers.js";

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

describe("user service", () => {
  it("invites, changes a role, and removes access without returning the password", async () => {
    const app = createApp({ config: testConfig() });
    const admin = await createUser({ email: "ada@example.com", displayName: "Ada" });
    const { agent } = await login(app, "ada@example.com");
    const http = authed(agent);

    const created = await http.post("/api/users").send({
      email: "Bea@Example.com",
      role: "MEMBER",
      password: "password-ok-12",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ email: "bea@example.com", role: "MEMBER", status: "ACTIVE", self: false });
    expect(JSON.stringify(created.body)).not.toContain("password-ok-12");

    const listed = await http.get("/api/users");
    expect(listed.status).toBe(200);
    expect(listed.body.map((person) => person.email)).toEqual(["ada@example.com", "bea@example.com"]);
    expect(listed.body[0].self).toBe(true);

    const changed = await http.patch(`/api/users/${created.body.id}`).send({ role: "READONLY" });
    expect(changed.status).toBe(200);
    expect(changed.body.role).toBe("READONLY");

    const selfRemoved = await http.delete(`/api/users/${admin._id}`);
    expect(selfRemoved.status).toBe(409);
    expect(selfRemoved.body.code).toBe("cannot_remove_self");

    const removed = await http.delete(`/api/users/${created.body.id}`);
    expect(removed.status).toBe(204);
    const after = await http.get("/api/users");
    expect(after.body.map((person) => person.email)).toEqual(["ada@example.com"]);

    const demoted = await http.patch(`/api/users/${admin._id}`).send({ role: "MEMBER" });
    expect(demoted.status).toBe(409);
    expect(demoted.body.code).toBe("last_admin");
  });

  it("refuses a reader and a duplicate email", async () => {
    const app = createApp({ config: testConfig() });
    await createUser({ email: "ada@example.com" });
    await createUser({ email: "reader@example.com", role: "READONLY" });
    const admin = await login(app, "ada@example.com");
    const reader = await login(app, "reader@example.com");

    const denied = await authed(reader.agent).get("/api/users");
    expect(denied.status).toBe(403);

    const duplicate = await authed(admin.agent).post("/api/users").send({
      email: "ada@example.com",
      role: "MEMBER",
      password: "password-ok-12",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("email_taken");
  });
});
