/**
 * Tarea del pipeline del proyecto activo.
 * Una tarea puede apuntar a una change proposal. Se omite el id de propuesta si la tarea se creó a mano.
 * Los handoffs guardan el agent, un resumen breve y la hora. No se almacena código fuente.
 *
 * @param {object} task Tarea almacenada.
 * @returns {object} Campos que el cliente puede ver.
 */
import mongoose from "mongoose";

const handoffSchema = new mongoose.Schema(
  {
    agent: { type: String, required: true },
    summary: { type: String, required: true },
    timestamp: { type: Date, required: true },
  },
  { _id: false },
);

const summarySchema = new mongoose.Schema(
  {
    files: { type: Number, required: true },
    additions: { type: Number, required: true },
    deletions: { type: Number, required: true },
    qaPassed: { type: Number, required: true },
    qaTotal: { type: Number, required: true },
  },
  { _id: false },
);

const taskSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    code: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    proposalId: { type: String },
    proposalStatus: { type: String },
    title: { type: String, required: true },
    description: { type: String, required: true },
    stage: { type: String, required: true, enum: ["ANALISIS", "DESARROLLO", "QA", "COMPLETADO"] },
    status: {
      type: String,
      required: true,
      enum: ["En curso", "En corrección", "Pendiente aprobación", "Aprobada", "Rechazada"],
    },
    agents: { type: [String], required: true },
    assignee: { type: String, required: true },
    requireApproval: { type: Boolean, required: true },
    iteration: { type: String, required: true },
    branch: { type: String, required: true },
    handoffs: { type: [handoffSchema], default: [] },
    artifacts: { type: [String], default: [] },
    changesSummary: { type: summarySchema, required: true },
    paused: { type: Boolean, required: true },
    createdBy: { type: String, required: true },
    createdByName: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "tasks", versionKey: false },
);

taskSchema.index({ proposalId: 1 }, { unique: true, sparse: true });
taskSchema.index({ projectId: 1, code: 1 }, { unique: true });

export const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);

export function toTask(task) {
  return {
    id: task._id,
    code: task.code,
    projectId: task.projectId,
    proposalId: task.proposalId,
    title: task.title,
    description: task.description,
    stage: task.stage,
    status: task.status,
    agents: task.agents,
    assignee: task.assignee,
    requireApproval: task.requireApproval,
    iteration: task.iteration,
    branch: task.branch,
    handoffs: (task.handoffs || []).map((item) => ({
      agent: item.agent,
      summary: item.summary,
      timestamp: iso(item.timestamp),
    })),
    artifacts: task.artifacts || [],
    changesSummary: plainSummary(task.changesSummary),
    paused: task.paused,
    createdBy: task.createdBy,
    createdByName: task.createdByName,
    createdAt: iso(task.createdAt),
    updatedAt: iso(task.updatedAt),
  };
}

function plainSummary(summary) {
  return {
    files: numberOrZero(summary?.files),
    additions: numberOrZero(summary?.additions),
    deletions: numberOrZero(summary?.deletions),
    qaPassed: numberOrZero(summary?.qaPassed),
    qaTotal: numberOrZero(summary?.qaTotal),
  };
}

function numberOrZero(value) {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function iso(value) {
  const date = value instanceof Date ? value : new Date(value || 0);
  if (Number.isNaN(date.getTime())) {
    return new Date(0).toISOString();
  }
  return date.toISOString();
}
