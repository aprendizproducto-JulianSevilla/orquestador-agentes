import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { CloneFailedError } from "../src/errors.js";
import { Project } from "../src/projects/projectModel.js";
import { createQualityService } from "../src/quality/qualityService.js";
import { createScanService } from "../src/scans/scanService.js";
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

function hub() {
  return { publish() {}, subscribe() {}, close() {} };
}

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

async function waitUntilGone(directory) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      await fs.stat(directory);
    } catch (error) {
      if (error.code === "ENOENT") {
        return;
      }
      throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("The temporary clone was not removed");
}

async function waitUntil(read) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const scan = await read();
    if (scan && scan.status !== "RUNNING") {
      return scan;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("The scan did not finish");
}

describe("scan service", () => {
  it("clones into a temporary directory, records quality, and finishes", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const directories = [];
    const quality = createQualityService();
    const scans = createScanService({
      cipher: createTokenCipher(null),
      cloner: async ({ directory, repositoryUrl, branch }) => {
        directories.push(directory);
        expect(repositoryUrl).toBe("https://github.com/acme/widget");
        expect(branch).toBe("main");
        await fs.writeFile(path.join(directory, "README.md"), "# Hola\n");
      },
      hub: hub(),
      quality,
    });
    const started = await scans.start({ id: user._id, role: "ADMIN" }, projectId, "127.0.0.1");
    expect(started.status).toBe("RUNNING");
    const finished = await waitUntil(() => scans.latest(projectId));
    expect(finished.status).toBe("COMPLETED");
    expect(finished.paths).toEqual(["README.md"]);
    expect(finished.percent).toBe(100);
    const audit = await quality.latest(projectId);
    expect(audit.scanId).toBe(finished.id);
    expect(audit.score).toBe(100);
    const history = await scans.history(projectId);
    expect(history).toHaveLength(1);
    expect(history[0].paths).toBeUndefined();
    for (const directory of directories) {
      await waitUntilGone(directory);
    }
  });

  it("rejects a second scan while one is running and a member who cannot manage projects", async () => {
    const admin = await createUser({ email: "admin@example.com" });
    const member = await createUser({ email: "member@example.com", role: "MEMBER" });
    const projectId = await seedProject(admin._id);
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    const scans = createScanService({
      cipher: createTokenCipher(null),
      cloner: async ({ directory }) => {
        await fs.writeFile(path.join(directory, "README.md"), "# Hola\n");
        await gate;
      },
      hub: hub(),
      quality: createQualityService(),
    });
    await scans.start({ id: admin._id, role: "ADMIN" }, projectId, null);
    await expect(scans.start({ id: admin._id, role: "ADMIN" }, projectId, null)).rejects.toMatchObject({
      code: "scan_in_progress",
    });
    await expect(scans.start({ id: member._id, role: "MEMBER" }, projectId, null)).rejects.toMatchObject({
      code: "forbidden",
    });
    release();
    const finished = await waitUntil(() => scans.latest(projectId));
    expect(finished.status).toBe("COMPLETED");
    await expect(scans.latest(crypto.randomUUID())).rejects.toMatchObject({ code: "project_not_found" });
  });

  it("marks the scan failed when the clone fails", async () => {
    const user = await createUser({ email: "admin@example.com" });
    const projectId = await seedProject(user._id);
    const scans = createScanService({
      cipher: createTokenCipher(null),
      cloner: async () => {
        throw new CloneFailedError("clone_failed", "El repositorio no existe en GitHub.");
      },
      hub: hub(),
      quality: createQualityService(),
    });
    await scans.start({ id: user._id, role: "ADMIN" }, projectId, null);
    const finished = await waitUntil(() => scans.latest(projectId));
    expect(finished.status).toBe("FAILED");
    expect(finished.errorCode).toBe("clone_failed");
    expect(finished.errorMessage).toBe("El repositorio no existe en GitHub.");
  });
});
