/**
 * Two identical six-line blocks must be reported with a real percentage.
 * Secrets and excluded directories stay out of the window scan.
 */
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { analyzeDuplicates } from "../src/quality/duplicatesAnalyzer.js";

const roots = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("duplicate blocks", () => {
  it("measures a shared six-line block and skips secrets", async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), "dup-"));
    roots.push(root);
    const block = ["const a = 1;", "const b = 2;", "const c = 3;", "const d = 4;", "const e = 5;", "const f = 6;"].join("\n");
    await mkdir(path.join(root, "src"), { recursive: true });
    await mkdir(path.join(root, "node_modules"), { recursive: true });
    await writeFile(path.join(root, "src", "One.js"), `${block}\n`);
    await writeFile(path.join(root, "src", "Two.js"), `${block}\n`);
    await writeFile(path.join(root, "node_modules", "Skip.js"), `${block}\n`);
    await writeFile(path.join(root, "passwords.js"), `${block}\n`);
    const report = await analyzeDuplicates(root);
    expect(report.pending).toBe(false);
    expect(report.percent).toBeGreaterThan(0);
    expect(report.duplicatedLines).toBeGreaterThan(0);
    expect(report.affectedFiles).toEqual(["src/One.js", "src/Two.js"]);
    expect(report.blockCount).toBe(1);
    expect(report.blocks[0].occurrences).toEqual([
      { path: "src/One.js", start: 1, end: 6 },
      { path: "src/Two.js", start: 1, end: 6 },
    ]);
  });
});
