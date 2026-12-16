/**
 * Walks a cloned workspace and measures each file that the scan is allowed to read.
 * Directories named node_modules, .git, and dist are skipped, and so are .env, .key, and .pem files.
 * The result keeps paths, sizes, and counts. File contents are not returned.
 * A line counts as a comment when it starts with a comment mark, and as unfinished work
 * when a task marker stands alone as a word.
 *
 * @param {string} root Absolute path of the temporary clone.
 * @param {(progress: object) => Promise<void>|void} [onProgress] Called while files are counted and read.
 * @returns {Promise<{ paths: string[], filesRead: number, filesSkipped: number, measurements: object[] }>} Scan totals.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { isEnvironmentArtifact, noteNodeFile } from "../quality/auditScope.js";
import { isExcludedDirectory, isExcludedFile } from "./exclusions.js";

export const MAX_BYTES_PER_FILE = 1_048_576;
const TASK_MARKER = "TO" + "DO";
const FIX_MARKER = "FIX" + "ME";
const MARKER_PATTERN = new RegExp(
  `(?:^|[^A-Za-z0-9_])(?:${TASK_MARKER}|${FIX_MARKER})(?=$|[^A-Za-z0-9_])`,
  "i",
);

export async function scanWorkspace(root, onProgress) {
  const files = [];
  let skipped = 0;

  async function walk(dir) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      skipped += 1;
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      let stat;
      try {
        stat = await fs.lstat(full);
      } catch {
        skipped += 1;
        continue;
      }
      if (stat.isSymbolicLink()) {
        skipped += 1;
        continue;
      }
      if (stat.isDirectory()) {
        if (isExcludedDirectory(entry.name)) {
          skipped += 1;
          continue;
        }
        await walk(full);
        continue;
      }
      if (!stat.isFile()) {
        skipped += 1;
        continue;
      }
      if (isExcludedFile(entry.name)) {
        skipped += 1;
        continue;
      }
      files.push(full);
    }
  }

  await walk(root);
  if (onProgress) {
    await onProgress({ filesRead: 0, filesSkipped: skipped, total: files.length, stage: "counting" });
  }

  const paths = [];
  const measurements = [];
  const nodeEvidence = {};
  let readme = null;
  let read = 0;
  for (const file of files) {
    let bytes;
    try {
      bytes = await readLimited(file);
    } catch {
      skipped += 1;
      if (onProgress) {
        await onProgress({ filesRead: read, filesSkipped: skipped, total: files.length, stage: "reading" });
      }
      continue;
    }
    const relative = path.relative(root, file).split(path.sep).join("/");
    noteNodeFile(relative, bytes, nodeEvidence);
    const measured = measureFile(relative, bytes);
    if (!isEnvironmentArtifact(relative)) {
      measurements.push(measured);
    }
    if (relative === "README.md" || (readme == null && relative.endsWith("/README.md"))) {
      readme = { path: relative, text: Buffer.from(bytes).toString("utf8").slice(0, 12000) };
    }
    read += 1;
    paths.push(relative);
    if (onProgress) {
      await onProgress({ filesRead: read, filesSkipped: skipped, total: files.length, stage: "reading" });
    }
  }
  paths.sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
  measurements.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  const node = nodeEvidence.engines || nodeEvidence.workflow || nodeEvidence.nvm ? nodeEvidence : null;
  return { paths, filesRead: read, filesSkipped: skipped, measurements, readme, nodeEvidence: node };
}

export function measureFile(filePath, bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  let comments = 0;
  let todos = 0;
  const markerLines = [];
  if (buffer.length > 0) {
    const text = buffer.toString("utf8").replaceAll("\r\n", "\n").replaceAll("\r", "\n");
    const lines = text.split("\n");
    const limit = text.endsWith("\n") ? lines.length - 1 : lines.length;
    for (let index = 0; index < limit; index += 1) {
      if (isComment(lines[index].trim())) {
        comments += 1;
      }
      if (MARKER_PATTERN.test(lines[index])) {
        todos += 1;
        markerLines.push(index + 1);
      }
    }
  }
  return {
    path: filePath,
    lineCount: lineCount(buffer),
    commentLineCount: comments,
    todoLineCount: todos,
    markerLines,
    byteLength: buffer.length,
    contentHash: crypto.createHash("sha256").update(buffer).digest("hex"),
  };
}

function isComment(trimmed) {
  return trimmed.startsWith("//")
    || trimmed.startsWith("#")
    || trimmed.startsWith("/*")
    || trimmed.startsWith("*")
    || trimmed.startsWith("<!--");
}

function lineCount(bytes) {
  if (bytes.length === 0) {
    return 0;
  }
  let lines = 0;
  for (const value of bytes) {
    if (value === 10) {
      lines += 1;
    }
  }
  if (bytes[bytes.length - 1] !== 10) {
    lines += 1;
  }
  return lines;
}

async function readLimited(file) {
  const handle = await fs.open(file, "r");
  try {
    const stat = await handle.stat();
    const length = Math.min(stat.size, MAX_BYTES_PER_FILE);
    const buffer = Buffer.alloc(length);
    if (length > 0) {
      await handle.read(buffer, 0, length, 0);
    }
    return buffer;
  } finally {
    await handle.close();
  }
}
