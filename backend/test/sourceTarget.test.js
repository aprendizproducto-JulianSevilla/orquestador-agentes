import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectTarget } from "../src/chat/sourceTarget.js";

describe("chat source detection", () => {
  it("reads a GitHub URL and a bare owner/repo, and leaves questions alone", async () => {
    const url = await detectTarget("https://github.com/acme/widget");
    expect(url).toMatchObject({ kind: "github", owner: "acme", name: "widget", branch: "", normalized: "https://github.com/acme/widget" });
    const short = await detectTarget("acme/widget");
    expect(short.normalized).toBe("https://github.com/acme/widget");
    expect(await detectTarget("¿Qué hace App?")).toBeNull();
    expect(await detectTarget("src/App.java")).toBeNull();
  });

  it("uses an existing local folder and rejects a missing one", async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), "orq-chat-"));
    const found = await detectTarget(root);
    expect(found.kind).toBe("local");
    expect(found.path).toBe(path.resolve(root));
    await expect(detectTarget(path.join(root, "missing-folder"))).rejects.toMatchObject({
      status: 400,
    });
    await fs.rm(root, { recursive: true, force: true });
  });
});
