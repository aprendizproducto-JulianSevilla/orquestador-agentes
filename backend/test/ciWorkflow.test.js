import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const workflowPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.github/workflows/ci.yml");

describe("CI workflow", () => {
  it("tests the backend with Node 22 and npm", () => {
    const text = fs.readFileSync(workflowPath, "utf8");
    const backend = text.split(/^ {2}frontend:/m)[0];
    expect(backend).toContain("actions/setup-node@v4");
    expect(backend).toContain('node-version: "22"');
    expect(backend).toContain("working-directory: backend");
    expect(backend).toContain("npm ci");
    expect(backend).toContain("npm test");
    expect(backend).not.toContain("setup-java");
    expect(backend).not.toContain("mvnw");
  });
});
