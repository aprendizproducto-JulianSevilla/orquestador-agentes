import { describe, expect, it } from "vitest";
import { buildBriefing } from "../src/chat/briefing.js";

describe("chat briefing", () => {
  it("uses the stored score, letter, and long-file finding", () => {
    const parts = buildBriefing({
      project: { owner: "acme", name: "widget", branch: "main" },
      scan: { filesRead: 2, filesSkipped: 0, paths: ["src/App.java", "src/App.test.js"], status: "COMPLETED" },
      audit: {
        score: 74,
        findings: [{ path: "src/App.java", severity: "MEDIUM", kind: "LARGE_FILE", detail: "Tiene 301 líneas." }],
      },
    });
    expect(parts.map((part) => part.agent)).toEqual(["COORDINATOR", "DEVELOPER", "QA"]);
    expect(parts[0].content).toContain("2 de 2 archivos leídos");
    expect(parts[1].content).toContain("src/App.java");
    expect(parts[1].content).toContain("301");
    expect(parts[2].content).toContain("74 de 100");
    expect(parts[2].content).toContain("letra C");
    expect(parts[2].content).toContain("1 de 1 archivos fuente");
    expect(parts[2].citations).toEqual([{ path: "src/App.java", line: 1 }]);
  });

  it("does not invent a score when the audit is missing", () => {
    const parts = buildBriefing({
      project: { owner: "local", name: "demo", branch: "local" },
      scan: { filesRead: 0, filesSkipped: 0, paths: [] },
      audit: null,
    });
    expect(parts[2].content).toContain("no tiene una auditoría");
    expect(parts[2].content).not.toMatch(/\d+ de 100/);
  });
});
