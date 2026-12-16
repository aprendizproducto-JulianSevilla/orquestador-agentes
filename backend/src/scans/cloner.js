/**
 * Clones a GitHub repository with isomorphic-git or copies a local folder.
 * When branch is empty, the remote default branch is cloned (no forced main).
 * After clone, the checked-out branch name is read (abbrev-ref HEAD).
 * @param {{ directory: string, repositoryUrl: string, branch: string, token: string|null }} input Clone request.
 * @returns {Promise<{ branch: string|null }>} Resolved branch name when cloning from GitHub.
 */
import fs from "node:fs";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import { CloneFailedError } from "../errors.js";
import { usesExplicitBranch } from "../projects/githubUrl.js";
import { cloneErrorDetail } from "./cloneMessage.js";
import { copyLocalWorkspace, isLocalDirectory } from "./localReader.js";

export async function cloneRepository({ directory, repositoryUrl, branch, token }) {
  if (await isLocalDirectory(repositoryUrl)) {
    try {
      await copyLocalWorkspace(repositoryUrl, directory);
      return { branch: null };
    } catch (error) {
      throw new CloneFailedError("clone_failed", cloneErrorDetail(error, token));
    }
  }
  try {
    const options = {
      fs,
      http,
      dir: directory,
      url: repositoryUrl,
      depth: 1,
      onAuth: token ? () => ({ username: "x-access-token", password: token }) : undefined,
    };
    if (usesExplicitBranch(branch)) {
      options.ref = branch;
      options.singleBranch = true;
    }
    await git.clone(options);
    const checkedOut = await git.currentBranch({ fs, dir: directory, fullname: false });
    return { branch: checkedOut || branch || null };
  } catch (error) {
    throw new CloneFailedError(cloneErrorCode(error), cloneErrorDetail(error, token));
  }
}

export function cloneErrorCode(error) {
  const parts = [];
  let current = error;
  for (let depth = 0; current && depth < 5; depth += 1) {
    parts.push(String(current.message || ""));
    const next = current.cause;
    current = next && next !== current ? next : null;
  }
  const message = parts.join(" ").toLowerCase();
  if (message.includes("not authorized")
    || message.includes("authentication")
    || message.includes("401")
    || message.includes("403")) {
    return "authentication_failed";
  }
  if ((message.includes("branch") || message.includes("ref")) && message.includes("not found")) {
    return "branch_not_found";
  }
  return "clone_failed";
}