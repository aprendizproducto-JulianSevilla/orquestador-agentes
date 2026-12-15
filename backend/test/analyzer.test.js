/**
 * Locks penalties of 15, 8 and 3 and the rules that apply to every measured file.
 * Source files need a partner test. Names with secret, credential, or password are exposed.
 * Markers and thin comments also count on tests and documentation.
 * A short file does not fail the comment rule. The score stops at zero.
 */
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
  it("penalizes every measured file and any source file without a partner test", () => {
    const result = analyze([
      file("src/App.js", { lineCount: 301, commentLineCount: 0, todoLineCount: 2, markerLines: [4], contentHash: "same" }),
      file("src/Copy.js", { contentHash: "same" }),
      file("src/projects/projectService.js"),
      file("secrets.yml", { byteLength: 8, contentHash: "secret-file" }),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toEqual(expect.arrayContaining([
      "src/App.js:LARGE_FILE",
      "src/App.js:MISSING_TEST",
      "src/App.js:TODOS",
      "src/App.js:LOW_COMMENTS",
      "src/App.js:DUPLICATE",
      "src/Copy.js:DUPLICATE",
      "src/Copy.js:MISSING_TEST",
      "src/projects/projectService.js:MISSING_TEST",
      "secrets.yml:EXPOSED_CONFIG",
    ]));
    expect(result.findings.find((item) => item.kind === "TODOS").detail).toContain("Línea 4.");
    expect(result.findings[0].severity).toBe("HIGH");
    expect(result.score).toBe(31);
  });

  it("does not require a test for a test file or an empty duplicate", () => {
    const result = analyze([
      file("src/App.test.js", { contentHash: "empty", byteLength: 0 }),
      file("src/Other.test.js", { contentHash: "empty", byteLength: 0 }),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("flags password names and applies size, markers and comments to every file", () => {
    const noisy = { lineCount: 400, commentLineCount: 0, todoLineCount: 4 };
    const result = analyze([
      file("package-lock.json", noisy),
      file(".env.example", noisy),
      file("src/auth/passwords.js", noisy),
      file("src/crypto/tokenCipher.js"),
      file("src/App.test.js", noisy),
      file("README.md", noisy),
      file("vite.config.js"),
      file("src/main.jsx"),
      file("src/Widget.js", { lineCount: 20, commentLineCount: 0, todoLineCount: 1 }),
      file(".env"),
      file("server.key"),
      file("credentials.json"),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toEqual(expect.arrayContaining([
      "package-lock.json:LARGE_FILE",
      "package-lock.json:LOW_COMMENTS",
      "package-lock.json:TODOS",
      ".env.example:LARGE_FILE",
      "src/auth/passwords.js:EXPOSED_CONFIG",
      "src/auth/passwords.js:LARGE_FILE",
      "src/auth/passwords.js:MISSING_TEST",
      "src/crypto/tokenCipher.js:MISSING_TEST",
      "src/App.test.js:LARGE_FILE",
      "src/App.test.js:TODOS",
      "README.md:LARGE_FILE",
      "vite.config.js:MISSING_TEST",
      "src/main.jsx:MISSING_TEST",
      "src/Widget.js:MISSING_TEST",
      "src/Widget.js:TODOS",
      ".env:EXPOSED_CONFIG",
      "server.key:EXPOSED_CONFIG",
      "credentials.json:EXPOSED_CONFIG",
    ]));
    expect(kinds).not.toContain("package-lock.json:MISSING_TEST");
    expect(kinds).not.toContain(".env.example:EXPOSED_CONFIG");
    expect(kinds).not.toContain("src/crypto/tokenCipher.js:EXPOSED_CONFIG");
    expect(kinds).not.toContain("src/App.test.js:MISSING_TEST");
    expect(kinds).not.toContain("README.md:MISSING_TEST");
    expect(kinds).toEqual(expect.arrayContaining([
      "src/App.test.js:LOW_COMMENTS",
      "README.md:LOW_COMMENTS",
      "README.md:TODOS",
    ]));
    expect(kinds).not.toContain("src/Widget.js:LOW_COMMENTS");
  });

  it("uses penalties of 15, 8 and 3 and stops at zero", () => {
    expect(analyze([file("credentials.json")]).score).toBe(85);
    expect(analyze([
      file("src/Big.js", { lineCount: 301, commentLineCount: 40 }),
    ]).score).toBe(84);
    expect(analyze([
      file("src/App.test.js", { todoLineCount: 1, lineCount: 20, commentLineCount: 5 }),
    ]).score).toBe(97);
    const many = analyze(Array.from({ length: 40 }, (_, index) => (
      file(`src/note${index}.test.js`, { todoLineCount: 1, lineCount: 20, commentLineCount: 5 })
    )));
    expect(many.score).toBe(0);
  });
});
