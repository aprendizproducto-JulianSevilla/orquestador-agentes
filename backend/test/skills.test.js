import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../skills");

describe("agent skills", () => {
  it("keeps the four roles in order and forbids invented lines", () => {
    const coordinator = fs.readFileSync(path.join(dir, "coordinador.md"), "utf8");
    const analyst = fs.readFileSync(path.join(dir, "analista.md"), "utf8");
    const dev = fs.readFileSync(path.join(dir, "dev.md"), "utf8");
    const qa = fs.readFileSync(path.join(dir, "qa.md"), "utf8");
    expect(coordinator).toMatch(/Fase 1[\s\S]*Analista[\s\S]*Fase 2[\s\S]*Dev[\s\S]*Fase 3[\s\S]*QA/);
    expect(coordinator).toContain("archivo exacto");
    expect(analyst).toContain("C1");
    expect(analyst).toContain("criterio");
    expect(dev).toContain("OWASP");
    expect(qa).toMatch(/\bPASS\b/);
    expect(qa).toMatch(/\bFAIL\b/);
    expect(qa).toContain("`npm test`");
    for (const text of [coordinator, analyst, dev, qa]) {
      expect(text.split("\n").length).toBeLessThan(250);
    }
  });
});
