/**
 * Inicia un scan, clona la rama en un directorio temporal y registra la calidad.
 * Solo un administrador puede iniciar un scan. Un segundo scan espera hasta que el primero salga de RUNNING.
 * Se inyectan el cloner, el progress hub y el quality service.
 * executeScan elimina el directorio temporal en un bloque finally.
 * Un fallo de clone marca el scan como FAILED y conserva el error code.
 * El contenido de los archivos se mide y luego se descarta. MongoDB guarda paths y conteos.
 * @param {object} deps Cipher, cloner, progress hub y quality service.
 * @returns {object} start, latest, history, events, discardProject y markInterrupted.
 * Un token del proyecto se abre solo para el clone y no se escribe en el scan.
 * El registro de calidad usa las mediciones y no los bytes del archivo.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { recordAudit } from "../audit/auditService.js";
import { CloneFailedError, projectNotFound, scanInProgress, scanNotFound } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { Scan, toScan } from "./scanModel.js";
import { failureCode, openToken, percentFor, requireManager } from "./scanLimits.js";
import { rememberDuplicates } from "../quality/duplicatesAnalyzer.js";
import { keepScanNote } from "./scanNotes.js";
// Duplicate blocks stay in memory for the dictamen. The source bytes are not stored.
import { scanWorkspace } from "./scanner.js";
export function createScanService({ cipher, cloner, hub, quality }) {
  const cancelled = new Set();
  let tail = Promise.resolve();

  function lock(task) {
    const run = tail.then(task, task);
    tail = run.then(() => undefined, () => undefined);
    return run;
  }

  async function start(user, projectId, ipAddress) {
    requireManager(user);
    return lock(async () => {
      const project = await Project.findById(projectId);
      if (!project) {
        throw projectNotFound();
      }
      if (project.tokenCiphertext && !cipher.isConfigured()) {
        throw new TokenKeyMissingError();
      }
      const running = await Scan.exists({ projectId, status: "RUNNING" });
      if (running) {
        throw scanInProgress();
      }
      const scan = await Scan.create({
        _id: crypto.randomUUID(),
        projectId,
        status: "RUNNING",
        percent: 0,
        filesRead: 0,
        filesSkipped: 0,
        paths: [],
        stage: "cloning",
        createdBy: user.id,
        startedAt: new Date(),
      });
      await recordAudit(user.id, "SCAN_STARTED", "scan", scan._id, "started", ipAddress);
      setImmediate(() => {
        executeScan(scan._id).catch((error) => {
          console.warn(`Scan ${scan._id} failed (${error?.name || "Error"})`);
        });
      });
      return toScan(scan);
    });
  }

  async function latest(projectId) {
    if (!(await Project.exists({ _id: projectId }))) {
      throw projectNotFound();
    }
    const scan = await Scan.findOne({ projectId }).sort({ startedAt: -1 });
    if (!scan) {
      throw scanNotFound();
    }
    return toScan(scan);
  }

  async function history(projectId) {
    if (!(await Project.exists({ _id: projectId }))) {
      throw projectNotFound();
    }
    const scans = await Scan.find({ projectId }).sort({ startedAt: -1 });
    return scans.map((scan) => toScan(scan, { summary: true }));
  }

  async function events(projectId, scanId, res) {
    const scan = await lock(async () => {
      const found = await Scan.findOne({ _id: scanId, projectId });
      if (!found) {
        throw scanNotFound();
      }
      return found;
    });
    hub.subscribe(res, scan);
  }

  async function discardProject(projectId) {
    await lock(async () => {
      const running = await Scan.find({ projectId, status: "RUNNING" });
      for (const scan of running) {
        cancelled.add(scan._id);
        hub.close(scan._id);
      }
      await quality.discardProject(projectId);
      await Scan.deleteMany({ projectId });
    });
  }

  async function markInterrupted() {
    await lock(async () => {
      const running = await Scan.find({ status: "RUNNING" });
      for (const scan of running) {
        scan.status = "FAILED";
        scan.errorCode = "interrupted";
        scan.stage = "failed";
        scan.finishedAt = new Date();
        await scan.save();
        hub.publish(scan, false);
        await recordAudit(scan.createdBy, "SCAN_FAILED", "scan", scan._id, "interrupted", null);
      }
    });
  }

  async function executeScan(scanId) {
    let workspace = null;
    try {
      const scan = await loadRunning(scanId);
      if (!scan) {
        return;
      }
      const project = await Project.findById(scan.projectId);
      if (!project || stopped(scanId)) {
        return;
      }
      workspace = await fs.mkdtemp(path.join(os.tmpdir(), "orquestador-scan-"));
      await publish(scan, 5, 0, 0, "cloning");
      if (stopped(scanId)) {
        return;
      }
      const token = await openToken(cipher, project);
      const cloned = await cloner({
        directory: workspace,
        repositoryUrl: project.repositoryUrl,
        branch: project.branch,
        token,
      });
      if (cloned?.branch && !String(project.branch || "").trim()) {
        project.branch = cloned.branch;
        project.updatedAt = new Date();
        await project.save();
      }
      if (stopped(scanId)) {
        return;
      }
      await publish(scan, 10, 0, 0, "counting");
      const walk = await scanWorkspace(workspace, async ({ filesRead, filesSkipped, total, stage }) => {
        if (stopped(scanId)) {
          return;
        }
        await publish(scan, percentFor(filesRead, total, stage), filesRead, filesSkipped, stage);
      });
      if (stopped(scanId)) {
        return;
      }
      await lock(async () => {
        if (stopped(scanId) || !(await Scan.exists({ _id: scanId }))) {
          return;
        }
        keepScanNote(scanId, walk);
        await rememberDuplicates(scanId, workspace);
        await quality.record(scan.projectId, scanId, walk.measurements);
        scan.status = "COMPLETED";
        scan.percent = 100;
        scan.filesRead = walk.filesRead;
        scan.filesSkipped = walk.filesSkipped;
        scan.paths = walk.paths;
        scan.stage = "completed";
        scan.errorCode = undefined;
        scan.finishedAt = new Date();
        await scan.save();
        hub.publish(scan, true);
        await recordAudit(scan.createdBy, "SCAN_COMPLETED", "scan", scanId, `files=${walk.filesRead}`, null);
      });
    } catch (error) {
      const detail = error instanceof CloneFailedError && error.detail ? error.detail : null;
      await fail(scanId, failureCode(error), detail);
    } finally {
      if (workspace) {
        await fs.rm(workspace, { recursive: true, force: true });
      }
      cancelled.delete(scanId);
    }
  }

  async function loadRunning(scanId) {
    return lock(async () => {
      if (stopped(scanId)) {
        return null;
      }
      const scan = await Scan.findById(scanId);
      if (!scan || scan.status !== "RUNNING") {
        return null;
      }
      return scan;
    });
  }

  async function publish(scan, percent, filesRead, filesSkipped, stage) {
    await lock(async () => {
      if (stopped(scan._id) || !(await Scan.exists({ _id: scan._id }))) {
        return;
      }
      if (scan.percent === percent && scan.filesRead === filesRead && scan.filesSkipped === filesSkipped && scan.stage === stage) {
        return;
      }
      scan.percent = percent;
      scan.filesRead = filesRead;
      scan.filesSkipped = filesSkipped;
      scan.stage = stage;
      await scan.save();
      hub.publish(scan, false);
    });
  }

  async function fail(scanId, code, errorMessage = null) {
    await lock(async () => {
      if (cancelled.has(scanId)) {
        return;
      }
      const scan = await Scan.findById(scanId);
      if (!scan || scan.status !== "RUNNING") {
        return;
      }
      scan.status = "FAILED";
      scan.errorCode = code;
      scan.errorMessage = errorMessage || undefined;
      scan.stage = "failed";
      scan.finishedAt = new Date();
      await scan.save();
      hub.publish(scan, false);
      const auditDetail = errorMessage ? errorMessage.slice(0, 80) : code;
      await recordAudit(scan.createdBy, "SCAN_FAILED", "scan", scanId, auditDetail, null);
    });
  }

  function stopped(scanId) {
    return cancelled.has(scanId);
  }

  return { start, latest, history, events, discardProject, markInterrupted };
}
