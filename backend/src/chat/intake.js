/**
 * Accepts a chat command that either starts a scan or asks the selected agent.
 * A GitHub URL, owner/repo, or an existing local folder is saved as the project and scanned.
 * The briefing writes Coordinador, Analista, Dev, and QA from the scan, the audit, and the README.
 * A question still needs a completed scan and does not invent an analysis.
 * The local folder is stored as the repository path. The scan copies it and deletes only the copy.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { HttpError, forbidden, projectNotFound, validationError } from "../errors.js";
import { canManageProjects, canUseChat } from "../users/authorization.js";
import { Project, toProject } from "../projects/projectModel.js";
import { Scan } from "../scans/scanModel.js";
import { QualityAudit } from "../quality/qualityService.js";
import { peekDuplicateReport } from "../quality/duplicatesAnalyzer.js";
import { peekScanNote, readLocalNodeEvidence, readLocalReadme } from "../scans/scanNotes.js";
import { buildAgentReport } from "./multiAgentAuditor.js";
import { ChatMessage } from "./chatService.js";
import { openSession, requireSession, touchSession } from "./chatSessionModel.js";
import { usesExplicitBranch } from "../projects/githubUrl.js";
import { detectTarget } from "./sourceTarget.js";

const AGENTS = new Set(["COORDINATOR", "ANALYST", "DEVELOPER", "QA"]);

/**
 * @param {{ chat: object, scans: object }} deps Chat and scan services.
 * @returns {object} command and briefing.
 */
export function createChatIntake({ chat, scans }) {
  return {
    async command(user, body, ipAddress) {
      requireWriter(user);
      const message = readMessage(body);
      const agent = readAgent(body);
      const target = await detectTarget(message);
      if (target) {
        return openSource(user, target, message, agent, ipAddress, body.sessionId);
      }
      const project = await Project.findOne().sort({ createdAt: -1 });
      if (!project) {
        throw validationError([{ field: "message", message: "Pega una URL de GitHub o una carpeta local." }]);
      }
      const payload = { agent, message };
      if (body.sessionId) {
        payload.sessionId = body.sessionId;
      }
      const reply = await chat.post(user, project._id, payload, ipAddress);
      return { project: toProject(project), briefingPending: false, reply };
    },

    async briefing(user, projectId, sessionId) {
      requireWriter(user);
      const project = await Project.findById(projectId);
      if (!project) {
        throw projectNotFound();
      }
      const session = await requireSession(project, user.id, sessionId);
      if (!session) {
        throw new HttpError(404, "No encontrado", "No encontramos esa sesión.", "session_not_found");
      }
      const stored = await existingBriefing(projectId, session._id);
      if (stored) {
        return stored;
      }
      const scan = await Scan.findOne({ projectId, status: "COMPLETED" }).sort({ startedAt: -1 });
      if (!scan) {
        throw validationError([{ field: "message", message: "El escaneo todavía no terminó." }]);
      }
      const audit = await QualityAudit.findOne({ projectId, scanId: scan._id });
      const noted = peekScanNote(scan._id);
      const readme = noted?.readme || await readLocalReadme(project.repositoryUrl);
      const parts = buildAgentReport({
        project,
        scan,
        audit: audit ? { score: audit.score, findings: audit.findings } : null,
        readme,
        nodeEvidence: noted?.node || await readLocalNodeEvidence(project.repositoryUrl),
        duplicates: peekDuplicateReport(scan._id),
      });
      const created = [];
      let stamp = Date.now();
      for (const part of parts) {
        const doc = await ChatMessage.create({
          _id: crypto.randomUUID(),
          projectId,
          sessionId: session._id,
          role: "ASSISTANT",
          agent: part.agent,
          content: part.content,
          citations: part.citations,
          createdAt: new Date(stamp),
        });
        stamp += 1;
        created.push(toPublic(doc));
      }
      await touchSession(session._id);
      await recordAudit(user.id, "CHAT_MESSAGE", "chat", projectId, "agent=COORDINATOR", null);
      return created;
    },
  };

  async function openSource(user, target, message, agent, ipAddress, sessionId) {
    if (!canManageProjects(user.role)) {
      throw forbidden();
    }
    const project = await ensureProject(user, target, ipAddress);
    const session = await openSession(project, user.id, sessionId);
    await ChatMessage.create({
      _id: crypto.randomUUID(),
      projectId: project._id,
      sessionId: session._id,
      role: "USER",
      agent,
      content: message,
      citations: [],
      authorId: user.id,
      createdAt: new Date(),
    });
    await touchSession(session._id);
    const scan = await scans.start(user, project._id, ipAddress);
    return { project: toProject(project), scan, briefingPending: true };
  }
}

async function ensureProject(user, target, ipAddress) {
  const repositoryUrl = target.kind === "github" ? target.normalized : target.path;
  const found = await Project.findOne({ repositoryUrl });
  if (found) {
    if (target.kind === "github") {
      found.branch = usesExplicitBranch(target.branch) ? target.branch : "";
    }
    found.updatedAt = new Date();
    await found.save();
    return found;
  }
  const now = new Date();
  const id = crypto.randomUUID();
  const project = await Project.create({
    _id: id,
    owner: target.kind === "github" ? target.owner : "local",
    name: target.name,
    repositoryUrl,
    branch: target.kind === "github" ? (target.branch || "") : "local",
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
  });
  const label = `${project.owner}/${project.name}`.slice(0, 80);
  await recordAudit(user.id, "PROJECT_CREATED", "project", id, label, ipAddress);
  return project;
}

async function existingBriefing(projectId, sessionId) {
  const messages = await ChatMessage.find({ projectId, sessionId }).sort({ createdAt: 1 });
  const lastUser = [...messages].reverse().find((item) => item.role === "USER");
  if (!lastUser) {
    return null;
  }
  const after = messages.filter((item) => item.role === "ASSISTANT" && item.createdAt > lastUser.createdAt);
  const agents = after.slice(0, 4).map((item) => item.agent);
  const expected = ["COORDINATOR", "ANALYST", "DEVELOPER", "QA"];
  if (expected.every((agent, index) => agents[index] === agent)) {
    return after.slice(0, 4).map(toPublic);
  }
  return null;
}

function toPublic(message) {
  return {
    id: message._id,
    projectId: message.projectId,
    role: message.role,
    agent: message.agent,
    content: message.content,
    citations: (message.citations ?? []).map((citation) => ({ path: citation.path, line: citation.line })),
    createdAt: message.createdAt.toISOString(),
  };
}

function readMessage(body) {
  const message = body && typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    throw validationError([{ field: "message", message: "Escribe un mensaje." }]);
  }
  if (message.length > 4000) {
    throw validationError([{ field: "message", message: "El mensaje es demasiado largo." }]);
  }
  return message;
}

function readAgent(body) {
  const agent = body && typeof body.agent === "string" ? body.agent : "";
  if (!AGENTS.has(agent)) {
    throw validationError([{ field: "agent", message: "Elige un agente." }]);
  }
  return agent;
}

function requireWriter(user) {
  if (!user || !canUseChat(user.role)) {
    throw forbidden();
  }
}
