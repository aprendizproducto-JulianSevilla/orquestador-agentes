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
    expect(coordinator).toContain("Analista, después Dev, después QA");
    expect(coordinator).toContain("No inventás archivos ni líneas");
    expect(analyst).toContain("C1");
    expect(analyst).toContain("H1");
    expect(dev).toContain("path traversal");
    expect(qa).toContain("APROBADO/PASS");
    expect(qa).toContain("REPROBADO/FAIL");
    expect(qa).toContain("No ejecutes `npm test`");
    for (const text of [coordinator, analyst, dev, qa]) {
      expect(text.split("\n").length).toBeLessThan(250);
    }
  });
});
