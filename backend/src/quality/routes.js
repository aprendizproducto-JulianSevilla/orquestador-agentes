/**
 * HTTP route that returns the latest quality audit for a project.
 * @param {object} quality Quality service created with the application.
 * @returns {import('express').Router} Router mounted under the project.
 */
import { Router } from "express";
import { projectNotFound, sendJson } from "../errors.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { Project } from "../projects/projectModel.js";
import { Scan } from "../scans/scanModel.js";
import { analyzeDuplicates, peekDuplicateReport } from "./duplicatesAnalyzer.js";

const EMPTY = {
  pending: true, percent: 0, totalLines: 0, duplicatedLines: 0,
  filesAnalyzed: 0, filesSkipped: 0, affectedFiles: [], blockCount: 0, blocks: [],
};

export function qualityRouter(quality) {
  const router = Router({ mergeParams: true });
  router.get("/", asyncHandler(async (req, res) => {
    sendJson(res, 200, await quality.latest(req.params.projectId));
  }));
  router.get("/duplicates", asyncHandler(async (req, res) => {
    const project = await Project.findById(req.params.projectId);
    if (!project) {
      throw projectNotFound();
    }
    const scan = await Scan.findOne({ projectId: project._id, status: "COMPLETED" }).sort({ startedAt: -1 });
    const noted = scan ? peekDuplicateReport(scan._id) : null;
    if (noted) {
      sendJson(res, 200, noted);
      return;
    }
    const local = project.repositoryUrl && !/^https?:\/\//i.test(project.repositoryUrl);
    sendJson(res, 200, local ? await analyzeDuplicates(project.repositoryUrl) : EMPTY);
  }));
  return router;
}
