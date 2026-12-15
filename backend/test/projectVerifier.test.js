/**
 * The verifier reads package.json and the path list. It never spawns npm test.
 * Penalties stay at 15, 8, and 3. A missing engines field is not treated as a failure.
 */
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { verifyProject } from "../src/quality/projectVerifier.js";

const roots = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("project verifier", () => {
  it("reads engines, the test script, CI, and the penalty table", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "verify-"));
    roots.push(root);
    await writeFile(path.join(root, "package.json"), JSON.stringify({
      engines: { node: ">=22.0.0" },
      scripts: { test: "vitest run" },
    }));
    const result = await verifyProject({
      root,
      paths: [".github/workflows/ci.yml", "src/App.test.js", "src/App.js"],
      nodeVersion: "22.13.0",
    });
    expect(result.executed).toBe(false);
    expect(result.nodeDeclared).toBe(true);
    expect(result.nodeOk).toBe(true);
    expect(result.hasTestScript).toBe(true);
    expect(result.hasTests).toBe(true);
    expect(result.hasWorkflow).toBe(true);
    expect(result.penalties).toEqual({ high: 15, medium: 8, low: 3 });
  });
});
