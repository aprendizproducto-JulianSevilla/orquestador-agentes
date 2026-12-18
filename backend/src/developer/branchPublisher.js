/**
 * Clona un repositorio y hace push de una propuesta aprobada en una work branch segura.
 * La rama no puede ser main ni la base branch del proyecto, y el push ref es solo esa rama.
 * assertSafeWorkBranch lanza antes de cualquier comando Git si el nombre no está permitido.
 * @param {string} workBranch Rama que recibirá el commit.
 * @param {string} baseBranch Rama configurada en el proyecto.
 * @returns {Promise<void>} Se resuelve después del push de la work branch.
 */
import fs from "node:fs";
import git from "isomorphic-git";
import http from "isomorphic-git/http/node";
import { unsafeBranch } from "../errors.js";
import { cloneRepository } from "../scans/cloner.js";
import { applyProposalFiles, writeFallbackNote } from "./patches.js";

const AUTHOR = { name: "Agente Desarrollador", email: "developer@orquestador.local" };

export function assertSafeWorkBranch(workBranch, baseBranch) {
  if (typeof workBranch !== "string" || workBranch.trim() === "") {
    throw unsafeBranch();
  }
  if (workBranch === baseBranch || workBranch.toLowerCase() === "main") {
    throw unsafeBranch();
  }
  if (workBranch.startsWith("/") || workBranch.includes("..") || workBranch.includes("\\") || /\s/.test(workBranch)) {
    throw unsafeBranch();
  }
}

export async function publishProposalBranch({ directory, repositoryUrl, baseBranch, workBranch, token, proposal }) {
  assertSafeWorkBranch(workBranch, baseBranch);
  await cloneRepository({
    directory,
    repositoryUrl,
    branch: baseBranch,
    token,
  });
  await git.branch({ fs, dir: directory, ref: workBranch, checkout: true });
  await assertCheckedOut(directory, workBranch, baseBranch);
  let paths = await applyProposalFiles(directory, proposal);
  if (paths.length === 0) {
    paths = await writeFallbackNote(directory, proposal);
  }
  for (const filepath of paths) {
    await git.add({ fs, dir: directory, filepath });
  }
  await git.commit({
    fs,
    dir: directory,
    message: commitMessage(proposal.title),
    author: AUTHOR,
    disallowEmpty: true,
  });
  await assertCheckedOut(directory, workBranch, baseBranch);
  await git.push({
    fs,
    http,
    dir: directory,
    remote: "origin",
    ref: workBranch,
    remoteRef: workBranch,
    force: false,
    onAuth: () => ({ username: "x-access-token", password: token }),
  });
}

async function assertCheckedOut(directory, workBranch, baseBranch) {
  const current = await git.currentBranch({ fs, dir: directory, fullname: false });
  if (current !== workBranch) {
    throw unsafeBranch();
  }
  assertSafeWorkBranch(current, baseBranch);
}

function commitMessage(title) {
  const line = String(title || "Propuesta de cambio").replace(/\s+/g, " ").trim();
  return line.slice(0, 72) || "Propuesta de cambio";
}
