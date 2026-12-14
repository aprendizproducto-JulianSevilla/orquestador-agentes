import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { measureFile, scanWorkspace } from "../src/scans/scanner.js";
import { cloneErrorCode } from "../src/scans/cloner.js";

const directories = [];

async function tempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-test-"));
  directories.push(dir);
  return dir;
}

afterEach(async () => {
  while (directories.length > 0) {
    await fs.rm(directories.pop(), { recursive: true, force: true });
  }
});

describe("workspace scanner", () => {
  it("skips excluded directories and secret files and keeps relative paths", async () => {
    const root = await tempDir();
    await fs.mkdir(path.join(root, "node_modules"), { recursive: true });
    await fs.writeFile(path.join(root, "node_modules", "skip.js"), "secret");
    await fs.mkdir(path.join(root, "src"), { recursive: true });
    await fs.writeFile(path.join(root, "src", "App.js"), "export const value = 1;\n// nota\n");
    await fs.writeFile(path.join(root, ".env"), "TOKEN=1\n");
    await fs.writeFile(path.join(root, "server.key"), "key");

    const walk = await scanWorkspace(root);
    expect(walk.paths).toEqual(["src/App.js"]);
    expect(walk.filesRead).toBe(1);
    expect(walk.filesSkipped).toBe(3);
    expect(walk.measurements[0].lineCount).toBe(2);
    expect(walk.measurements[0].commentLineCount).toBe(1);
  });

  it("counts lines, comments and TODO markers without keeping the text", () => {
    const measured = measureFile("src/App.js", Buffer.from("const a = 1;\n// TODO: revisar\n"));
    expect(measured.lineCount).toBe(2);
    expect(measured.todoLineCount).toBe(1);
    expect(measured.commentLineCount).toBe(1);
    expect(measured.contentHash).toHaveLength(64);
    expect(measured).not.toHaveProperty("text");
  });
});

describe("clone errors", () => {
  it("maps authentication and missing branch messages", () => {
    expect(cloneErrorCode(new Error("Authentication failed: 401"))).toBe("authentication_failed");
    expect(cloneErrorCode(new Error("branch feature not found"))).toBe("branch_not_found");
    expect(cloneErrorCode(new Error("network down"))).toBe("clone_failed");
  });
});
