/**
 * Lists, creates, and moves pipeline tasks for the active project.
 * Listing also links change proposals that do not have a task yet.
 * With no project, or when that link step cannot run, the board is empty and still succeeds.
 * Approve and reject update a linked proposal when it is still pending.
 * Nothing here pushes a branch. Applying a change stays on the proposal flow.
 * A reader may look. Creating and moving a task requires a member or an administrator.
 * Pause and reassign stay on the task. They do not change a linked proposal.
 * The iteration text advances when adjustments are requested, and it never passes the limit.
 *
 * @param {object} deps Developer service used when a task approves or rejects its proposal.
 * @returns {object} list, create, act, and discardProject.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { forbidden, HttpError, validationError } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { canApproveChanges } from "../users/authorization.js";
import { nextCode, syncProposalTasks } from "./taskSync.js";
import { Task, toTask } from "./taskModel.js";

const AGENTS = ["ANALISTA", "DESARROLLADOR", "QA"];
const STAGE_AGENT = { ANALISIS: "ANALISTA", DESARROLLO: "DESARROLLADOR", QA: "QA", COMPLETADO: "QA" };
const NEXT_STAGE = { ANALISIS: "DESARROLLO", DESARROLLO: "QA", QA: "COMPLETADO" };
const EMPTY_SUMMARY = { files: 0, additions: 0, deletions: 0, qaPassed: 0, qaTotal: 0 };

export function createTaskService({ developer }) {
  return {
    async list() {
      try {
        const project = await activeProject();
        if (!project) {
          return { project: null, tasks: [] };
        }
        try {
          await syncProposalTasks(project._id, project.branch);
        } catch (error) {
          if (error instanceof HttpError) {
            throw error;
          }
        }
        const stored = await Task.find({ projectId: project._id }).sort({ createdAt: 1 });
        return { project: publicProject(project), tasks: stored.map(toTask) };
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }
        return { project: null, tasks: [] };
      }
    },

    async create(user, body, ipAddress) {
      requireApprover(user);
      const project = await activeProject();
      if (!project) {
        throw noProject();
      }
      const errors = validateCreate(body);
      if (errors.length > 0) {
        throw validationError(errors);
      }
      const now = new Date();
      const task = await Task.create({
        _id: crypto.randomUUID(),
        code: await nextCode(project._id),
        projectId: project._id,
        title: body.title.trim(),
        description: body.description.trim(),
        stage: "ANALISIS",
        status: "En curso",
        agents: body.agents,
        assignee: "ANALISTA",
        requireApproval: Boolean(body.requireApproval),
        iteration: "1 de 3",
        branch: project.branch,
        handoffs: [{ agent: "ANALISTA", summary: body.description.trim().slice(0, 240), timestamp: now }],
        artifacts: [],
        changesSummary: EMPTY_SUMMARY,
        paused: false,
        createdBy: user.id,
        createdByName: user.displayName,
        createdAt: now,
        updatedAt: now,
      });
      await recordAudit(user.id, "TASK_CREATED", "task", task._id, task.code, ipAddress);
      return toTask(task);
    },

    async act(user, taskId, body, ipAddress) {
      requireApprover(user);
      const task = await Task.findById(taskId);
      if (!task) {
        throw taskNotFound();
      }
      const action = body?.action;
      if (action === "approve") {
        await decideLinked(developer, user, task, "APPROVED", ipAddress);
        task.status = "Aprobada";
        task.stage = "COMPLETADO";
        task.proposalStatus = task.proposalId ? "APPROVED" : task.proposalStatus;
        task.assignee = "QA";
        pushHandoff(task, "QA", "Cambios aprobados.");
      } else if (action === "request_changes") {
        task.status = "En corrección";
        task.stage = "DESARROLLO";
        task.assignee = "DESARROLLADOR";
        task.iteration = bumpIteration(task.iteration);
        pushHandoff(task, "DESARROLLADOR", "Se pidieron ajustes.");
      } else if (action === "reject") {
        await decideLinked(developer, user, task, "REJECTED", ipAddress);
        task.status = "Rechazada";
        task.stage = "COMPLETADO";
        task.proposalStatus = task.proposalId ? "REJECTED" : task.proposalStatus;
        pushHandoff(task, "QA", "Cambios rechazados.");
      } else if (action === "advance") {
        const next = NEXT_STAGE[task.stage];
        if (!next) {
          throw invalidAction();
        }
        task.stage = next;
        task.assignee = STAGE_AGENT[next];
        task.status = next === "COMPLETADO" ? "Aprobada" : "En curso";
        pushHandoff(task, task.assignee, `Pasó a ${next}.`);
      } else if (action === "pause") {
        task.paused = !task.paused;
        pushHandoff(task, task.assignee, task.paused ? "Tarea pausada." : "Tarea reanudada.");
      } else if (action === "reassign") {
        task.assignee = nextAgent(task.agents, task.assignee);
        pushHandoff(task, task.assignee, "Tarea reasignada.");
      } else {
        throw invalidAction();
      }
      task.updatedAt = new Date();
      await task.save();
      await recordAudit(user.id, auditAction(action), "task", task._id, `${task.code} ${task.stage}`.slice(0, 80), ipAddress);
      return toTask(task);
    },

    async discardProject(projectId) {
      await Task.deleteMany({ projectId });
    },
  };
}

async function decideLinked(developer, user, task, status, ipAddress) {
  if (!task.proposalId || !developer) {
    return;
  }
  try {
    await developer.decide(user, task.projectId, task.proposalId, { status }, ipAddress);
  } catch (error) {
    if (error?.code !== "invalid_transition") {
      throw error;
    }
  }
}

function pushHandoff(task, agent, summary) {
  task.handoffs.push({ agent, summary, timestamp: new Date() });
}

function bumpIteration(iteration) {
  const match = String(iteration).match(/^(\d+)\s+de\s+(\d+)$/);
  if (!match) {
    return "1 de 3";
  }
  const current = Math.min(Number(match[1]) + 1, Number(match[2]));
  return `${current} de ${match[2]}`;
}

function nextAgent(agents, current) {
  const list = agents.length > 0 ? agents : AGENTS;
  const index = list.indexOf(current);
  return list[(index + 1) % list.length];
}

function auditAction(action) {
  return {
    approve: "TASK_APPROVED",
    request_changes: "TASK_CHANGES_REQUESTED",
    reject: "TASK_REJECTED",
    advance: "TASK_ADVANCED",
    pause: "TASK_PAUSED",
    reassign: "TASK_REASSIGNED",
  }[action];
}

async function activeProject() {
  return Project.findOne().sort({ createdAt: -1 });
}

function publicProject(project) {
  return { id: project._id, owner: project.owner, name: project.name, branch: project.branch };
}

function requireApprover(user) {
  if (!user || !canApproveChanges(user.role)) {
    throw forbidden();
  }
}

function validateCreate(body) {
  if (!body || typeof body !== "object") {
    return [{ field: "title", message: "El título es obligatorio." }];
  }
  const errors = [];
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";
  if (!title || title.length > 160) {
    errors.push({ field: "title", message: "El título es obligatorio y admite hasta 160 caracteres." });
  }
  if (!description || description.length > 2000) {
    errors.push({ field: "description", message: "Describe qué debe lograr la tarea." });
  }
  if (!Array.isArray(body.agents) || body.agents.length === 0 || body.agents.some((agent) => !AGENTS.includes(agent))) {
    errors.push({ field: "agents", message: "Elige al menos un agente." });
  }
  return errors;
}

function noProject() {
  return new HttpError(409, "Sin proyecto", "Conecta un proyecto antes de crear una tarea.", "project_required");
}

function taskNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos esa tarea.", "task_not_found");
}

function invalidAction() {
  return new HttpError(400, "Acción no válida", "Esa acción no está disponible para la tarea.", "invalid_action");
}
