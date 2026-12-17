import { describe, expect, it } from "vitest";
import { analyze } from "../src/quality/analyzer.js";
import {
  hasTestPartner,
  isTestFile,
  skipsCommentRule,
  skipsLargeFileRule,
} from "../src/quality/auditScope.js";
import { auditCriteria } from "../src/reports/criteriaAuditor.js";

describe("isTestFile", () => {
  const cases = [
    ["src/App.test.js", true],
    ["src/App.spec.ts", true],
    ["container/smoke_test.py", true],
    ["handler_test.go", true],
    ["UserServiceTest.java", true],
    ["UserServiceTests.java", true],
    ["api/UserSpec.java", true],
    ["WidgetTest.cs", true],
    ["widget_spec.rb", true],
    ["UserTest.php", true],
    ["lib/widget_test.rs", true],
    ["test/cors.js", true],
    ["tests/integration/smoke.rs", true],
    ["src/test/helpers/fixture.py", true],
    ["__tests__/setup.js", true],
    ["spec/models/user_spec.rb", true],
    ["src/main.go", false],
    ["src/UserService.java", false],
  ];

  it.each(cases)("detects %s as test=%s", (filePath, expected) => {
    expect(isTestFile(filePath)).toBe(expected);
  });
});

describe("hasTestPartner", () => {
  it("matches Go, Java and Python partners", () => {
    const paths = ["handler_test.go", "UserServiceTest.java", "test_foo.py"];
    expect(hasTestPartner("handler.go", paths)).toBe(true);
    expect(hasTestPartner("UserService.java", paths)).toBe(true);
    expect(hasTestPartner("foo.py", paths)).toBe(true);
  });
});

describe("static rule exclusions", () => {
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

  it("skips comment ratio on CI workflow YAML", () => {
    expect(skipsCommentRule(".github/workflows/publish-container.yml")).toBe(true);
    expect(skipsCommentRule("docker-compose.yaml")).toBe(true);
    const noisy = { lineCount: 400, commentLineCount: 0, todoLineCount: 2 };
    const result = analyze([
      file(".github/workflows/publish-container.yml", noisy),
    ]);
    expect(result.findings.map((item) => item.kind)).toEqual([]);
  });

  it("skips static rules on binary assets and TOML config (pallets/click style paths)", () => {
    const noisy = { lineCount: 500, commentLineCount: 0, todoLineCount: 3, byteLength: 80_000, contentHash: "img" };
    expect(skipsCommentRule("examples/imagepipe/example01.jpg")).toBe(true);
    expect(skipsCommentRule("pyproject.toml")).toBe(true);
    const result = analyze([
      file("examples/imagepipe/example01.jpg", noisy),
      file("pyproject.toml", { ...noisy, contentHash: "toml", byteLength: 400 }),
      file("examples/imagepipe/example01-copy.jpg", { ...noisy, contentHash: "img" }),
    ]);
    expect(result.findings.map((item) => item.kind)).toEqual([]);
    expect(result.score).toBe(100);
  });

  it("skips large-file rule on tests and keeps it for src modules", () => {
    const noisy = { lineCount: 400, commentLineCount: 0 };
    expect(skipsLargeFileRule("container/smoke_test.py")).toBe(true);
    expect(skipsLargeFileRule("test/cors.js")).toBe(true);
    expect(skipsLargeFileRule("src/handler.go")).toBe(false);
    const result = analyze([
      file("container/smoke_test.py", noisy),
      file("handler_test.go", noisy),
      file("src/service.go", noisy),
    ]);
    const kinds = result.findings.map((item) => `${item.path}:${item.kind}`);
    expect(kinds).not.toContain("container/smoke_test.py:LARGE_FILE");
    expect(kinds).not.toContain("handler_test.go:LARGE_FILE");
    expect(kinds).not.toContain("container/smoke_test.py:LOW_COMMENTS");
    expect(kinds).toContain("src/service.go:LARGE_FILE");
  });
});

describe("criteriaAuditor qaStatus", () => {
  it("lists multi-language tests in existing and ignores them as missing", () => {
    const paths = [
      "container/smoke_test.py",
      "handler_test.go",
      "UserServiceTest.java",
      "test/cors.js",
      "src/cors.js",
    ];
    const result = auditCriteria({
      project: { owner: "acme", name: "cors" },
      scan: { paths },
      audit: { findings: [] },
      readme: null,
    });
    expect(result.qaStatus.existing).toEqual(expect.arrayContaining(paths.slice(0, 4)));
    expect(result.qaStatus.missing).toEqual([]);
  });
});