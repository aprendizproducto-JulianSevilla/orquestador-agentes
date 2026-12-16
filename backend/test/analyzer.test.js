/**
 * Locks penalties of 15, 8 and 3.
 * Generated files, tests, and docs skip the noisy rules.
 * A direct test is required for a service. A source module named passwords.js is not a secret.
 * A short file does not fail the comment rule. The score stops at zero.
 * A route is covered when the domain already has a service test.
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
      "src/App.js:TODOS",
      "src/App.js:LOW_COMMENTS",
      "src/App.js:DUPLICATE",
      "src/Copy.js:DUPLICATE",
      "src/projects/projectService.js:MISSING_TEST",
      "secrets.yml:EXPOSED_CONFIG",
    ]));
    expect(kinds).not.toContain("src/App.js:MISSING_TEST");
    expect(kinds).not.toContain("src/Copy.js:MISSING_TEST");
    expect(result.findings.find((item) => item.kind === "TODOS").detail).toContain("Línea 4.");
    expect(result.findings[0].severity).toBe("HIGH");
    expect(result.score).toBe(47);
  });

  it("does not require a test for a test file or an empty duplicate", () => {
    const result = analyze([
      file("src/App.test.js", { contentHash: "empty", byteLength: 0 }),
      file("src/Other.test.js", { contentHash: "empty", byteLength: 0 }),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("flags password names; size and comments only on source under src, lib or app", () => {
    const noisy = { lineCount: 400, commentLineCount: 0, todoLineCount: 4 };
    const result = analyze([
      file("package-lock.json", noisy),
      file("package.json", noisy),
      file(".env.example", noisy),
      file("src/auth/passwords.js", noisy),
      file("src/crypto/tokenCipher.js"),
      file("src/App.test.js", noisy),
      file("README.md", noisy),
      file("docs/guide.md", noisy),
      file("vite.config.js", noisy),
      file("src/main.jsx"),
      file("src/Widget.js", { lineCount: 20, commentLineCount: 0, todoLineCount: 1 }),
      file(".env"),
      file("server.key"),
      file("credentials.json"),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toEqual(expect.arrayContaining([
      "src/auth/passwords.js:LARGE_FILE",
      "src/Widget.js:TODOS",
      ".env:EXPOSED_CONFIG",
      "server.key:EXPOSED_CONFIG",
      "credentials.json:EXPOSED_CONFIG",
    ]));
    expect(kinds).not.toContain("package-lock.json:LARGE_FILE");
    expect(kinds).not.toContain("package-lock.json:LOW_COMMENTS");
    expect(kinds).not.toContain("package-lock.json:TODOS");
    expect(kinds).not.toContain("package.json:LARGE_FILE");
    expect(kinds).not.toContain("package.json:LOW_COMMENTS");
    expect(kinds).not.toContain(".env.example:LARGE_FILE");
    expect(kinds).not.toContain(".env.example:LOW_COMMENTS");
    expect(kinds).not.toContain("src/App.test.js:LARGE_FILE");
    expect(kinds).not.toContain("src/auth/passwords.js:EXPOSED_CONFIG");
    expect(kinds).not.toContain("src/auth/passwords.js:MISSING_TEST");
    expect(kinds).not.toContain("src/crypto/tokenCipher.js:MISSING_TEST");
    expect(kinds).not.toContain("vite.config.js:MISSING_TEST");
    expect(kinds).not.toContain("src/main.jsx:MISSING_TEST");
    expect(kinds).not.toContain("src/Widget.js:MISSING_TEST");
    expect(kinds).not.toContain(".env.example:EXPOSED_CONFIG");
    expect(kinds).not.toContain("src/App.test.js:LOW_COMMENTS");
    expect(kinds).not.toContain("src/App.test.js:TODOS");
    expect(kinds).not.toContain("README.md:LARGE_FILE");
    expect(kinds).not.toContain("README.md:LOW_COMMENTS");
    expect(kinds).not.toContain("README.md:TODOS");
    expect(kinds).not.toContain("docs/guide.md:LARGE_FILE");
    expect(kinds).not.toContain("docs/guide.md:LOW_COMMENTS");
    expect(kinds).not.toContain("vite.config.js:LARGE_FILE");
  });

  it("does not flag package.json or README.md for comment ratio or line count", () => {
    const hugeNoComments = { lineCount: 500, commentLineCount: 0, todoLineCount: 0 };
    const result = analyze([
      file("package.json", hugeNoComments),
      file("README.md", hugeNoComments),
      file("notes.txt", hugeNoComments),
      file("yarn.lock", { ...hugeNoComments, lineCount: 8000 }),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("uses penalties of 15, 8 and 3 and stops at zero", () => {
    expect(analyze([file("credentials.json")]).score).toBe(85);
    expect(analyze([
      file("src/Big.js", { lineCount: 301, commentLineCount: 40 }),
    ]).score).toBe(92);
    expect(analyze([
      file("src/App.test.js", { todoLineCount: 1, lineCount: 20, commentLineCount: 5 }),
    ]).score).toBe(100);
    const many = analyze(Array.from({ length: 40 }, (_, index) => (
      file(`src/note${index}.test.js`, { todoLineCount: 1, lineCount: 20, commentLineCount: 5 })
    )));
    expect(many.score).toBe(100);
  });

  it("accepts a domain test for routes and still requires one for a service", () => {
    const covered = analyze([
      file("backend/src/users/routes.js"),
      file("backend/src/users/userModel.js"),
      file("frontend/src/api/chat.js"),
      file("backend/test/userService.test.js"),
      file("frontend/src/api/chat.test.js"),
    ]);
    const kinds = covered.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).not.toContain("backend/src/users/routes.js:MISSING_TEST");
    expect(kinds).not.toContain("backend/src/users/userModel.js:MISSING_TEST");
    expect(kinds).not.toContain("frontend/src/api/chat.js:MISSING_TEST");
    const bare = analyze([
      file("backend/src/users/userService.js"),
      file("frontend/src/pages/ChatPage.jsx"),
    ]);
    expect(bare.findings.map((item) => item.kind)).toEqual(["MISSING_TEST", "MISSING_TEST"]);
  });
});
