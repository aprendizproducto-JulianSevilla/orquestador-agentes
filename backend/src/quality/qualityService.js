/**
 * Stores the analyzer result for one scan and returns the latest audit.
 * record does not keep source text, only the score and the findings.
 * latest fails when the project is unknown or no audit exists yet.
 * @returns {object} record, latest, and discardProject.
 * discardProject removes every audit when the project is deleted.
 * Counts of high, medium, and low findings are stored next to the score.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { projectNotFound, qualityNotFound } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { analyze } from "./analyzer.js";

const findingSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    severity: { type: String, required: true },
    kind: { type: String, required: true },
    detail: { type: String, required: true },
  },
  { _id: false },
);

const qualitySchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    projectId: { type: String, required: true, index: true },
    scanId: { type: String, required: true, index: true },
    score: { type: Number, required: true },
    highCount: { type: Number, required: true },
    mediumCount: { type: Number, required: true },
    lowCount: { type: Number, required: true },
    findings: { type: [findingSchema], default: [] },
    createdAt: { type: Date, required: true },
  },
  { collection: "quality_audits", versionKey: false },
);

export const QualityAudit = mongoose.models.QualityAudit || mongoose.model("QualityAudit", qualitySchema);

export function createQualityService() {
  return {
    async record(projectId, scanId, measurements) {
      const result = analyze(measurements);
      await QualityAudit.create({
        _id: crypto.randomUUID(),
        projectId,
        scanId,
        score: result.score,
        highCount: result.findings.filter((item) => item.severity === "HIGH").length,
        mediumCount: result.findings.filter((item) => item.severity === "MEDIUM").length,
        lowCount: result.findings.filter((item) => item.severity === "LOW").length,
        findings: result.findings,
        createdAt: new Date(),
      });
    },

    async latest(projectId) {
      if (!(await Project.exists({ _id: projectId }))) {
        throw projectNotFound();
      }
      const audit = await QualityAudit.findOne({ projectId }).sort({ createdAt: -1 });
      if (!audit) {
        throw qualityNotFound();
      }
      return {
        id: audit._id,
        projectId: audit.projectId,
        scanId: audit.scanId,
        score: audit.score,
        highCount: audit.highCount,
        mediumCount: audit.mediumCount,
        lowCount: audit.lowCount,
        findings: audit.findings.map((item) => ({
          path: item.path,
          severity: item.severity,
          kind: item.kind,
          detail: item.detail,
        })),
        createdAt: audit.createdAt.toISOString(),
      };
    },

    async discardProject(projectId) {
      await QualityAudit.deleteMany({ projectId });
    },
  };
}
