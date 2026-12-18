/**
 * Modelo Mongoose de un scan de repositorio.
 * toScan es el cuerpo de la API. toProgress es el payload de Server-Sent Events.
 * Un summary omite la lista de paths para que el historial sea pequeño.
 * @param {object} scan Scan almacenado.
 * @returns {object} Campos que el cliente puede ver.
 */
import mongoose from "mongoose";
import { omitNulls } from "../errors.js";

const scanSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    status: { type: String, required: true, enum: ["RUNNING", "COMPLETED", "FAILED"] },
    percent: { type: Number, required: true },
    filesRead: { type: Number, required: true },
    filesSkipped: { type: Number, required: true },
    paths: { type: [String], default: [] },
    errorCode: { type: String },
    errorMessage: { type: String },
    stage: { type: String },
    createdBy: { type: String },
    startedAt: { type: Date, required: true },
    finishedAt: { type: Date },
  },
  { collection: "scans", versionKey: false },
);

export const Scan = mongoose.models.Scan || mongoose.model("Scan", scanSchema);

export function toScan(scan, { summary = false } = {}) {
  const body = {
    id: scan._id,
    projectId: scan.projectId,
    status: scan.status,
    percent: scan.percent,
    filesRead: scan.filesRead,
    filesSkipped: scan.filesSkipped,
    errorCode: scan.errorCode ?? null,
    errorMessage: scan.errorMessage ?? null,
    startedAt: scan.startedAt.toISOString(),
    finishedAt: scan.finishedAt ? scan.finishedAt.toISOString() : null,
  };
  if (!summary) {
    body.paths = scan.paths ?? [];
    body.stage = scan.stage ?? null;
  }
  return omitNulls(body);
}

export function toProgress(scan, includePaths) {
  const withPaths = includePaths || scan.status === "COMPLETED";
  return omitNulls({
    scanId: scan._id,
    status: scan.status,
    percent: scan.percent,
    filesRead: scan.filesRead,
    filesSkipped: scan.filesSkipped,
    stage: scan.stage ?? null,
    paths: withPaths ? (scan.paths ?? []) : null,
    errorCode: scan.errorCode ?? null,
    errorMessage: scan.errorMessage ?? null,
  });
}
