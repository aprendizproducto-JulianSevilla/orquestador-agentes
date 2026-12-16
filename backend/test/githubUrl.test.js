import { describe, expect, it } from "vitest";
import { normalizeBranch, normalizeBranchOptional, parseGitHubRepositoryUrl, usesExplicitBranch } from "../src/projects/githubUrl.js";

describe("GitHub repository URL", () => {
  it("normalizes https GitHub URLs", () => {
    expect(parseGitHubRepositoryUrl("https://github.com/Acme/Widget.git").normalized).toBe("https://github.com/Acme/Widget");
    expect(parseGitHubRepositoryUrl("https://github.com/Acme/Widget/").name).toBe("Widget");
    const tree = parseGitHubRepositoryUrl("https://github.com/expressjs/cors/tree/master");
    expect(tree.normalized).toBe("https://github.com/expressjs/cors");
    expect(tree.branchFromUrl).toBe("master");
  });

  it("rejects URLs that are not a public GitHub https path", () => {
    expect(() => parseGitHubRepositoryUrl("git@github.com:Acme/Widget.git")).toThrow(/no es válida|https de GitHub/);
    expect(() => parseGitHubRepositoryUrl("https://github.com/Acme/Widget?token=1")).toThrow(/no es válida/);
    expect(() => parseGitHubRepositoryUrl("https://github.com/../Widget")).toThrow(/https de GitHub/);
  });
});

describe("branch names", () => {
  it("accepts a normal branch", () => {
    expect(normalizeBranch(" feature/demo ")).toBe("feature/demo");
  });

  it("rejects traversal and leading dashes", () => {
    expect(() => normalizeBranch("..")).toThrow(/no es válida/);
    expect(() => normalizeBranch("-main")).toThrow(/no es válida/);
    expect(() => normalizeBranch("")).toThrow(/obligatoria/);
  });

  it("allows an empty branch for the remote default on connect", () => {
    expect(normalizeBranchOptional("")).toBe("");
    expect(normalizeBranchOptional("  master ")).toBe("master");
    expect(usesExplicitBranch("")).toBe(false);
    expect(usesExplicitBranch("main")).toBe(true);
  });
});
