import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyLocalWorkspace } from "../src/scans/localReader.js";

describe("local folder reader", () => {
  it("copies a folder and leaves excluded names and the source in place", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "orq-src-"));
    const dest = await fs.mkdtemp(path.join(os.tmpdir(), "orq-dst-"));
    await fs.mkdir(path.join(root, "src"));
    await fs.mkdir(path.join(root, "node_modules"));
    await fs.mkdir(path.join(root, ".git"));
    await fs.mkdir(path.join(root, "dist"));
    await fs.writeFile(path.join(root, "src", "app.js"), "export const n = 1;\n");
    await fs.writeFile(path.join(root, ".env"), "SECRET=1\n");
    await fs.writeFile(path.join(root, "id.key"), "key");
    await fs.writeFile(path.join(root, "id.pem"), "pem");
    await fs.writeFile(path.join(root, "node_modules", "pkg.js"), "nope");
    await copyLocalWorkspace(root, dest);
    await expect(fs.readFile(path.join(dest, "src", "app.js"), "utf8")).resolves.toContain("export const n");
    await expect(fs.access(path.join(dest, "node_modules"))).rejects.toThrow();
    await expect(fs.access(path.join(dest, ".git"))).rejects.toThrow();
    await expect(fs.access(path.join(dest, "dist"))).rejects.toThrow();
    await expect(fs.access(path.join(dest, ".env"))).rejects.toThrow();
    await expect(fs.access(path.join(dest, "id.key"))).rejects.toThrow();
    await expect(fs.access(path.join(dest, "id.pem"))).rejects.toThrow();
    await expect(fs.access(path.join(root, "src", "app.js"))).resolves.toBeUndefined();
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(dest, { recursive: true, force: true });
  });
});
