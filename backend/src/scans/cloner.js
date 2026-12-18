/**
 * Clona un repositorio de GitHub con isomorphic-git o copia una carpeta local.
 * Sin una rama explícita, se resuelve la rama por defecto del remoto antes del clone.
 * Tras el clone, se lee la rama en checkout (abbrev-ref HEAD).
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import { CloneFailedError } from "../errors.js";
import { usesExplicitBranch } from "../projects/githubUrl.js";
import { cloneErrorDetail } from "./cloneMessage.js";
import { copyLocalWorkspace, isLocalDirectory } from "./localReader.js";

/** Devuelve onAuth para isomorphic-git cuando hay token de GitHub. */
function onAuthFactory(token) {
  return token ? () => ({ username: "x-access-token", password: token }) : undefined;
}

/** Lee HEAD del remoto (por ejemplo master en expressjs/cors). */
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

/** Ejecuta git.clone con singleBranch cuando hay ref concreta. */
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

/**
 * Clona GitHub o copia una carpeta local en directory.
 * Con rama vacía usa la rama por defecto del remoto; con main fallida reintenta esa rama por defecto.
 */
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