import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({
  clone: vi.fn(),
  currentBranch: vi.fn(),
  getRemoteInfo2: vi.fn(),
}));

vi.mock("isomorphic-git", () => ({ default: git }));
vi.mock("isomorphic-git/http/node", () => ({ default: {} }));

import { CloneFailedError } from "../src/errors.js";
import { usesExplicitBranch } from "../src/projects/githubUrl.js";
import { sanitizeCloneMessage } from "../src/scans/cloneMessage.js";
import { cloneErrorCode, cloneRepository, resolveRemoteDefaultBranch } from "../src/scans/cloner.js";

const directories = [];

async function tempDir() {
  const created = await fs.mkdtemp(path.join(os.tmpdir(), "orq-clone-"));
  directories.push(created);
  return created;
}

afterEach(async () => {
  vi.clearAllMocks();
  while (directories.length > 0) {
    await fs.rm(directories.pop(), { recursive: true, force: true });
  }
});

describe("clone branch selection", () => {
  it("resolves the remote default when branch is empty", async () => {
    const directory = await tempDir();
    git.getRemoteInfo2.mockResolvedValue({ defaultBranch: "refs/heads/master" });
    git.clone.mockResolvedValue(undefined);
    git.currentBranch.mockResolvedValue("master");
    const result = await cloneRepository({
      directory,
      repositoryUrl: "https://github.com/expressjs/cors",
      branch: "",
      token: null,
    });
    expect(git.getRemoteInfo2).toHaveBeenCalled();
    expect(git.clone).toHaveBeenCalledWith(expect.objectContaining({
      ref: "master",
      singleBranch: true,
    }));
    expect(result.branch).toBe("master");
  });

  it("checks out an explicit branch when one is stored on the project", async () => {
    const directory = await tempDir();
    git.clone.mockResolvedValue(undefined);
    git.currentBranch.mockResolvedValue("feature/demo");
    const result = await cloneRepository({
      directory,
      repositoryUrl: "https://github.com/acme/widget",
      branch: "feature/demo",
      token: null,
    });
    expect(git.getRemoteInfo2).not.toHaveBeenCalled();
    expect(git.clone).toHaveBeenCalledWith(expect.objectContaining({
      ref: "feature/demo",
      singleBranch: true,
    }));
    expect(result.branch).toBe("feature/demo");
  });

  it("falls back to the remote default when main was stored but does not exist", async () => {
    const directory = await tempDir();
    git.clone
      .mockRejectedValueOnce(new Error("Could not find main."))
      .mockResolvedValueOnce(undefined);
    git.getRemoteInfo2.mockResolvedValue({ defaultBranch: "refs/heads/master" });
    git.currentBranch.mockResolvedValue("master");
    const result = await cloneRepository({
      directory,
      repositoryUrl: "https://github.com/expressjs/cors",
      branch: "main",
      token: null,
    });
    expect(git.clone).toHaveBeenCalledTimes(2);
    expect(git.clone.mock.calls[1][0].ref).toBe("master");
    expect(result.branch).toBe("master");
  });
});

describe("resolveRemoteDefaultBranch", () => {
  it("strips refs/heads from HEAD", async () => {
    git.getRemoteInfo2.mockResolvedValue({ defaultBranch: "refs/heads/master" });
    await expect(resolveRemoteDefaultBranch("https://github.com/expressjs/cors", null)).resolves.toBe("master");
  });
});

describe("clone errors", () => {
  it("maps authentication and missing branch messages", () => {
    expect(cloneErrorCode(new Error("Authentication failed: 401"))).toBe("authentication_failed");
    expect(cloneErrorCode(new Error("branch feature not found"))).toBe("branch_not_found");
    expect(cloneErrorCode(new Error("Could not find main."))).toBe("branch_not_found");
    expect(cloneErrorCode(new Error("network down"))).toBe("clone_failed");
  });

  it("redacts tokens from stderr-like messages", () => {
    const secret = "ghp_abcdefghijklmnopqrst";
    expect(sanitizeCloneMessage(`fatal: ${secret} was rejected`, secret)).toBe("fatal: [token] was rejected");
    expect(sanitizeCloneMessage("https://x-access-token:abc@github.com/x")).toMatch(/\[redactado\]/);
  });

  it("throws CloneFailedError with a clear detail string", async () => {
    const directory = await tempDir();
    git.getRemoteInfo2.mockResolvedValue({ defaultBranch: "refs/heads/master" });
    git.clone.mockRejectedValue(new Error("Repository not found."));
    const error = await cloneRepository({
      directory,
      repositoryUrl: "https://github.com/acme/missing",
      branch: "",
      token: null,
    }).catch((caught) => caught);
    expect(error).toBeInstanceOf(CloneFailedError);
    expect(error.code).toBe("clone_failed");
    expect(error.detail).toBe("Repository not found.");
  });
});

describe("usesExplicitBranch", () => {
  it("treats empty and local as implicit default", () => {
    expect(usesExplicitBranch("")).toBe(false);
    expect(usesExplicitBranch("local")).toBe(false);
    expect(usesExplicitBranch("master")).toBe(true);
  });
});