/**
 * Clones a GitHub repository with isomorphic-git or copies a local folder.
 * Without an explicit branch, the remote default is resolved before clone.
 * After clone, the checked-out branch is read (abbrev-ref HEAD).
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import { CloneFailedError } from "../errors.js";
import { usesExplicitBranch } from "../projects/githubUrl.js";
import { cloneErrorDetail } from "./cloneMessage.js";
import { copyLocalWorkspace, isLocalDirectory } from "./localReader.js";

function onAuthFactory(token) {
  return token ? () => ({ username: "x-access-token", password: token }) : undefined;
}

/** Reads HEAD from the remote (for example master on expressjs/cors). */
export async function resolveRemoteDefaultBranch(repositoryUrl, token) {
  const info = await git.getRemoteInfo2({
    http,
    url: repositoryUrl,
    onAuth: onAuthFactory(token),
  });
  const head = info.defaultBranch;
  if (!head) {
    return null;
  }
  return head.replace(/^refs\/heads\//, "");
}

async function runClone(directory, repositoryUrl, ref, token) {
  const options = {
    fs,
    http,
    dir: directory,
    url: repositoryUrl,
    depth: 1,
    onAuth: onAuthFactory(token),
  };
  if (ref) {
    options.ref = ref;
    options.singleBranch = true;
  }
  await git.clone(options);
}

async function resetCloneDirectory(directory) {
  await fsp.rm(directory, { recursive: true, force: true });
  await fsp.mkdir(directory, { recursive: true });
}

function missingRefError(error) {
  const code = cloneErrorCode(error);
  if (code === "branch_not_found") {
    return true;
  }
  return /could not find/i.test(String(error?.message || ""));
}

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
    const explicit = usesExplicitBranch(branch);
    let ref = explicit ? String(branch).trim() : await resolveRemoteDefaultBranch(repositoryUrl, token);
    try {
      await runClone(directory, repositoryUrl, ref, token);
    } catch (error) {
      if (explicit && ref && missingRefError(error)) {
        const fallback = await resolveRemoteDefaultBranch(repositoryUrl, token);
        if (fallback && fallback !== ref) {
          await resetCloneDirectory(directory);
          await runClone(directory, repositoryUrl, fallback, token);
          ref = fallback;
        } else {
          throw error;
        }
      } else {
        throw error;
      }
    }
    const checkedOut = await git.currentBranch({ fs, dir: directory, fullname: false });
    return { branch: checkedOut || ref || null };
  } catch (error) {
    if (error instanceof CloneFailedError) {
      throw error;
    }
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
  if (message.includes("could not find")) {
    return "branch_not_found";
  }
  return "clone_failed";
}