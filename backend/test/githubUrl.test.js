import { describe, expect, it } from "vitest";
import { normalizeBranch, parseGitHubRepositoryUrl } from "../src/projects/githubUrl.js";

describe("GitHub repository URL", () => {
  it("normalizes https GitHub URLs", () => {
    expect(parseGitHubRepositoryUrl("https://github.com/Acme/Widget.git").normalized).toBe("https://github.com/Acme/Widget");
    expect(parseGitHubRepositoryUrl("https://github.com/Acme/Widget/").name).toBe("Widget");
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
});
