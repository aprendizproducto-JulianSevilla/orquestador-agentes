import { describe, expect, it } from "vitest";
import { analyze } from "../src/quality/analyzer.js";

function file(path, extra = {}) {
  return {
    path,
    lineCount: 10,
    commentLineCount: 5,
    todoLineCount: 0,
    byteLength: 20,
    contentHash: path,
    ...extra,
  };
}

describe("quality analyzer", () => {
  it("flags large files, missing tests, todos, comments, duplicates and exposed config", () => {
    const result = analyze([
      file("src/App.js", { lineCount: 301, commentLineCount: 0, todoLineCount: 2, contentHash: "same" }),
      file("src/Copy.js", { contentHash: "same" }),
      file("secrets.yml", { byteLength: 8, contentHash: "secret-file" }),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toContain("src/App.js:LARGE_FILE");
    expect(kinds).toContain("src/App.js:MISSING_TEST");
    expect(kinds).toContain("src/App.js:TODOS");
    expect(kinds).toContain("src/App.js:LOW_COMMENTS");
    expect(kinds).toContain("src/App.js:DUPLICATE");
    expect(kinds).toContain("secrets.yml:EXPOSED_CONFIG");
    expect(result.findings[0].severity).toBe("HIGH");
    expect(result.score).toBeLessThan(100);
  });

  it("does not require a test for a test file or an empty duplicate", () => {
    const result = analyze([
      file("src/App.test.js", { contentHash: "empty", byteLength: 0 }),
      file("src/Other.test.js", { contentHash: "empty", byteLength: 0 }),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.score).toBe(100);
  });
});
