import { describe, expect, it } from "vitest";
import { complete } from "../src/chat/mockLlm.js";

describe("mock LLM", () => {
  it("cites a real path at line 1 and keeps the developer off main", () => {
    const reply = complete({
      agent: "DEVELOPER",
      message: "mira el readme",
      paths: ["docs/README.md", "src/App.js"],
      history: [],
    });
    expect(reply.citations).toEqual([{ path: "docs/README.md", line: 1 }]);
    expect(reply.content).toContain("docs/README.md:1");
    expect(reply.content).toContain("No escribo en main.");
  });

  it("says when the scan has no files", () => {
    const reply = complete({ agent: "QA", message: "casos", paths: [], history: [{ role: "USER", content: "hola" }] });
    expect(reply.citations).toEqual([]);
    expect(reply.content).toContain("no hay archivos leídos");
    expect(reply.content).toContain("Sigo la conversación anterior.");
  });
});
