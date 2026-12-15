/**
 * Connects, lists, and deletes GitHub repositories for an administrator.
 * A token is sealed with the project id before it is stored.
 * Delete also discards scans, chat messages, quality audits, and proposals.
 * @param {object} deps Scans, chat, proposals, and the token cipher.
 * @returns {object} connect, list, and delete.
 * connect records PROJECT_CREATED with owner/name and no secret.
 * A member or a reader receives forbidden.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { forbidden, projectNotFound, validationError } from "../errors.js";
import { canManageProjects } from "../users/authorization.js";
import { normalizeBranch, parseGitHubRepositoryUrl } from "./githubUrl.js";
import { ensureInitialSession } from "../chat/chatSessionModel.js";
import { Project, toProject } from "./projectModel.js";

const MAX_AUDIT_DETAIL = 80;

export function createProjectService({ scans, chat, proposals, cipher, tasks }) {
  return {
    async connect(user, body, ipAddress) {
      requireManager(user);
      const errors = validateConnect(body);
      if (errors.length > 0) {
        throw validationError(errors);
      }
      const repository = parseGitHubRepositoryUrl(body.repositoryUrl);
      const branch = normalizeBranch(body.branch);
      const token = normalizeToken(body.token);
      const id = crypto.randomUUID();
      let tokenIv;
      let tokenCiphertext;
      if (token) {
        const sealed = cipher.seal(id, token);
        tokenIv = sealed.iv;
        tokenCiphertext = sealed.ciphertext;
      }
      const now = new Date();
      const project = await Project.create({
        _id: id,
        owner: repository.owner,
        name: repository.name,
        repositoryUrl: repository.normalized,
        branch,
        tokenIv,
        tokenCiphertext,
        createdBy: user.id,
        createdAt: now,
        updatedAt: now,
      });
      await recordAudit(user.id, "PROJECT_CREATED", "project", id, detail(repository.owner, repository.name), ipAddress);
      await ensureInitialSession(project, user.id);
      return toProject(project);
    },

    async list() {
      const projects = await Project.find().sort({ createdAt: -1 });
      return projects.map(toProject);
    },

    async delete(user, id, ipAddress) {
      requireManager(user);
      const project = await Project.findById(id);
      if (!project) {
        throw projectNotFound();
      }
      await scans.discardProject(id);
      await chat.discardProject(id);
      await proposals.discardProject(id);
      if (tasks) {
        await tasks.discardProject(id);
      }
      await Project.deleteOne({ _id: id });
      await recordAudit(user.id, "PROJECT_DELETED", "project", id, detail(project.owner, project.name), ipAddress);
    },
  };
}

function validateConnect(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [{ field: "repositoryUrl", message: "La URL del repositorio es obligatoria." }];
  }
  const errors = [];
  const repositoryUrl = typeof body.repositoryUrl === "string" ? body.repositoryUrl.trim() : "";
  const branch = typeof body.branch === "string" ? body.branch.trim() : "";
  const token = typeof body.token === "string" ? body.token : "";
  if (!repositoryUrl) {
    errors.push({ field: "repositoryUrl", message: "La URL del repositorio es obligatoria." });
  } else if (repositoryUrl.length > 300) {
    errors.push({ field: "repositoryUrl", message: "La URL es demasiado larga." });
  }
  if (!branch) {
    errors.push({ field: "branch", message: "La rama es obligatoria." });
  } else if (branch.length > 250) {
    errors.push({ field: "branch", message: "La rama es demasiado larga." });
  }
  if (token.trim().length > 500) {
    errors.push({ field: "token", message: "El token es demasiado largo." });
  }
  return errors;
}

function normalizeToken(token) {
  if (typeof token !== "string") {
    return null;
  }
  const trimmed = token.trim();
  return trimmed === "" ? null : trimmed;
}

function requireManager(user) {
  if (!user || !canManageProjects(user.role)) {
    throw forbidden();
  }
}

function detail(owner, name) {
  const value = `${owner}/${name}`;
  return value.length <= MAX_AUDIT_DETAIL ? value : value.slice(0, MAX_AUDIT_DETAIL);
}
