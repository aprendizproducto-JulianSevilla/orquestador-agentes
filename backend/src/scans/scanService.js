/**
 * Starts a scan, clones the branch into a temporary directory, and records quality.
 * Only an administrator can start a scan. A second scan waits until the first leaves RUNNING.
 * The clone, the progress hub, and the quality service are injected.
 * executeScan removes the temporary directory in a finally block.
 * A clone failure marks the scan FAILED and keeps the error code.
 * File contents are measured and then discarded. MongoDB stores paths and counts.
 * @param {object} deps Cipher, cloner, progress hub, and quality service.
 * @returns {object} start, latest, history, events, discardProject, and markInterrupted.
 * start returns the running scan immediately and finishes the work on a later turn.
 * latest and history fail when the project does not exist.
 * discardProject cancels a running scan and deletes its documents.
 * markInterrupted fails scans that were still running when the process stopped.
 * A project token is opened only for the clone and is not written to the scan.
 * Progress percents move from cloning to reading and end at 100 when the audit is stored.
 * The quality record uses the measurements and not the file bytes.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { recordAudit } from "../audit/auditService.js";
import { CloneFailedError, TokenKeyMissingError, TokenUnreadableError, forbidden, projectNotFound, scanInProgress, scanNotFound } from "../errors.js";
import { canManageProjects } from "../users/authorization.js";
import { Project } from "../projects/projectModel.js";
import { Scan, toScan } from "./scanModel.js";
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
      const token = await openToken(project);
      await cloner({
        directory: workspace,
        repositoryUrl: project.repositoryUrl,
        branch: project.branch,
        token,
      });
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
      if (error instanceof CloneFailedError) {
        await fail(scanId, error.code);
      } else if (error instanceof TokenUnreadableError) {
        await fail(scanId, "token_unreadable");
      } else if (error instanceof TokenKeyMissingError) {
        await fail(scanId, "token_key_missing");
      } else {
        console.warn(`Scan ${scanId} failed (${error?.name || "Error"})`);
        await fail(scanId, "scan_failed");
      }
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

  async function openToken(project) {
    if (!project.tokenCiphertext) {
      return null;
    }
    return cipher.open(project._id, project.tokenIv, project.tokenCiphertext);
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

  async function fail(scanId, code) {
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
      scan.stage = "failed";
      scan.finishedAt = new Date();
      await scan.save();
      hub.publish(scan, false);
      await recordAudit(scan.createdBy, "SCAN_FAILED", "scan", scanId, code, null);
    });
  }

  function stopped(scanId) {
    return cancelled.has(scanId);
  }

  return { start, latest, history, events, discardProject, markInterrupted };
}

function percentFor(filesRead, total, stage) {
  if (stage === "counting") {
    return 12;
  }
  if (total <= 0) {
    return 90;
  }
  return Math.min(95, 15 + Math.floor((75 * filesRead) / total));
}

function requireManager(user) {
  if (!user || !canManageProjects(user.role)) {
    throw forbidden();
  }
}
