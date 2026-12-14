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
      file("src/projects/projectService.js"),
      file("secrets.yml", { byteLength: 8, contentHash: "secret-file" }),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toContain("src/App.js:LARGE_FILE");
    expect(kinds).not.toContain("src/App.js:MISSING_TEST");
    expect(kinds).toContain("src/projects/projectService.js:MISSING_TEST");
    expect(kinds).toContain("src/App.js:TODOS");
    expect(kinds).toContain("src/App.js:LOW_COMMENTS");
    expect(kinds).toContain("src/App.js:DUPLICATE");
    expect(kinds).toContain("secrets.yml:EXPOSED_CONFIG");
    expect(result.findings[0].severity).toBe("HIGH");
    expect(result.score).toBe(62);
  });

  it("does not require a test for a test file or an empty duplicate", () => {
    const result = analyze([
      file("src/App.test.js", { contentHash: "empty", byteLength: 0 }),
      file("src/Other.test.js", { contentHash: "empty", byteLength: 0 }),
    ]);
    expect(result.findings).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("skips lockfiles, templates, tests, docs and entry files without hiding real secrets", () => {
    const noisy = { lineCount: 400, commentLineCount: 0, todoLineCount: 4 };
    const result = analyze([
      file("package-lock.json", noisy),
      file("yarn.lock", noisy),
      file("pnpm-lock.yaml", noisy),
      file(".env.example", noisy),
      file(".env.sample"),
      file(".env.template"),
      file("src/auth/passwords.js", noisy),
      file("src/crypto/tokenCipher.js"),
      file("src/App.test.js", noisy),
      file("src/AppTest.java", noisy),
      file("tests/test_widget.py", noisy),
      file("README.md", noisy),
      file(".cursor/rules/project-rules.mdc", noisy),
      file("vite.config.js"),
      file("vitest.config.ts"),
      file("src/main.jsx"),
      file("src/test/setup.js"),
      file("test/helpers.js"),
      file(".env"),
      file(".env.local"),
      file("server.key"),
      file("certs/app.pem"),
      file("credentials.json"),
      file("src/Widget.js", { lineCount: 20, commentLineCount: 0, todoLineCount: 1 }),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    const ignored = [
      "package-lock.json:LARGE_FILE",
      "package-lock.json:LOW_COMMENTS",
      "package-lock.json:MISSING_TEST",
      "yarn.lock:LARGE_FILE",
      "pnpm-lock.yaml:LOW_COMMENTS",
      ".env.example:EXPOSED_CONFIG",
      ".env.sample:EXPOSED_CONFIG",
      ".env.template:EXPOSED_CONFIG",
      "src/auth/passwords.js:EXPOSED_CONFIG",
      "src/crypto/tokenCipher.js:EXPOSED_CONFIG",
      "src/App.test.js:TODOS",
      "src/App.test.js:LOW_COMMENTS",
      "src/App.test.js:LARGE_FILE",
      "src/App.test.js:MISSING_TEST",
      "src/AppTest.java:TODOS",
      "tests/test_widget.py:TODOS",
      "README.md:TODOS",
      "README.md:LOW_COMMENTS",
      "README.md:MISSING_TEST",
      ".cursor/rules/project-rules.mdc:TODOS",
      "vite.config.js:MISSING_TEST",
      "vitest.config.ts:MISSING_TEST",
      "src/main.jsx:MISSING_TEST",
      "src/test/setup.js:MISSING_TEST",
      "test/helpers.js:MISSING_TEST",
    ];
    for (const item of ignored) {
      expect(kinds).not.toContain(item);
    }
    expect(kinds).toEqual(expect.arrayContaining([
      ".env:EXPOSED_CONFIG",
      ".env.local:EXPOSED_CONFIG",
      "server.key:EXPOSED_CONFIG",
      "certs/app.pem:EXPOSED_CONFIG",
      "credentials.json:EXPOSED_CONFIG",
      "src/Widget.js:TODOS",
      "src/crypto/tokenCipher.js:MISSING_TEST",
      "src/auth/passwords.js:LARGE_FILE",
      "src/auth/passwords.js:LOW_COMMENTS",
    ]));
    expect(kinds).not.toContain("src/Widget.js:MISSING_TEST");
    expect(kinds).not.toContain("src/auth/passwords.js:MISSING_TEST");
  });

  it("requires tests only for business logic and keeps minor findings off zero", () => {
    const covered = analyze([
      file("src/projects/projectService.js"),
      file("src/projects/projectService.test.js"),
      file("src/quality/analyzer.js"),
      file("src/scans/scanner.js"),
      file("src/developer/patches.js"),
      file("src/crypto/tokenCipher.js"),
      file("src/pages/QualityPage.jsx"),
      file("src/projects/routes.js"),
      file("src/projects/projectModel.js"),
      file("src/config.js"),
      file("src/db.js"),
      file("src/app.js"),
      file("src/server.js"),
      file("src/middleware/session.js"),
      file("frontend/src/api/projects.js"),
      file("frontend/src/layout/AppLayout.jsx"),
      file("frontend/src/auth/AuthProvider.jsx"),
      file("backend/test/api.test.js", { lineCount: 420, commentLineCount: 0 }),
      file("backend/test/developer.spec.js", { lineCount: 420, commentLineCount: 0 }),
    ]);
    const kinds = covered.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).toEqual(expect.arrayContaining([
      "src/quality/analyzer.js:MISSING_TEST",
      "src/scans/scanner.js:MISSING_TEST",
      "src/developer/patches.js:MISSING_TEST",
      "src/crypto/tokenCipher.js:MISSING_TEST",
      "src/pages/QualityPage.jsx:MISSING_TEST",
    ]));
    expect(kinds).not.toContain("src/projects/projectService.js:MISSING_TEST");
    for (const path of [
      "src/projects/routes.js",
      "src/projects/projectModel.js",
      "src/config.js",
      "src/db.js",
      "src/app.js",
      "src/server.js",
      "src/middleware/session.js",
      "frontend/src/api/projects.js",
      "frontend/src/layout/AppLayout.jsx",
      "frontend/src/auth/AuthProvider.jsx",
      "backend/test/api.test.js",
      "backend/test/developer.spec.js",
    ]) {
      expect(kinds).not.toContain(`${path}:MISSING_TEST`);
      expect(kinds).not.toContain(`${path}:LARGE_FILE`);
    }

    const minor = analyze(Array.from({ length: 30 }, (_, index) => (
      file(`src/note${index}.js`, { todoLineCount: 1, lineCount: 20, commentLineCount: 5 })
    )));
    expect(minor.score).toBe(85);
    expect(minor.score).toBeGreaterThan(0);

    expect(analyze([file("credentials.json")]).score).toBe(75);
    expect(analyze([file("src/Big.js", { lineCount: 301, commentLineCount: 40 })]).score).toBe(97);
  });
});
