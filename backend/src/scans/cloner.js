import fs from "node:fs";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import { CloneFailedError } from "../errors.js";

export async function cloneRepository({ directory, repositoryUrl, branch, token }) {
  try {
    await git.clone({
      fs,
      http,
      dir: directory,
      url: repositoryUrl,
      ref: branch,
      singleBranch: true,
      depth: 1,
      onAuth: token ? () => ({ username: "x-access-token", password: token }) : undefined,
    });
  } catch (error) {
    throw new CloneFailedError(cloneErrorCode(error));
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
