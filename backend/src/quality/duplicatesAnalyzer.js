/**
 * Detecta bloques de código duplicados con una ventana de seis líneas, como el escáner de referencia.
 * Se ignoran comentarios, líneas en blanco y líneas solo con llaves. Se omiten secretos y carpetas excluidas.
 * El resultado conserva rutas y rangos de líneas. No conserva el texto fuente.
 * Se devuelven como máximo 250 archivos de código y 200 bloques.
 */
import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";

const WINDOW = 6;
const MAX_FILES = 250;
const MAX_BYTES = 300_000;
const MAX_BLOCKS = 200;
const CODE = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".java", ".cs", ".go", ".php", ".rb", ".vue"]);
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", "coverage", ".next"]);
const saved = new Map();

/**
 * @param {string} root Directorio ya copiado o clonado para el escaneo.
 * @returns {Promise<object>} Porcentaje, líneas duplicadas, archivos afectados y fragmentos.
 */
export async function analyzeDuplicates(root) {
  const listed = await collect(root);
  const files = [];
  for (const relative of listed.paths) {
    const file = await readCode(root, relative);
    if (file) {
      files.push(file);
    }
  }
  const groups = windows(files);
  const marked = mark(groups);
  const ranges = rangesOf(files, marked);
  const blocks = blocksOf(ranges).slice(0, MAX_BLOCKS);
  const affected = [...new Set(blocks.flatMap((block) => block.occurrences.map((item) => item.path)))].sort();
  const total = files.reduce((sum, file) => sum + file.lines.length, 0);
  const duplicated = [...marked.values()].reduce((sum, set) => sum + set.size, 0);
  return {
    pending: false,
    percent: total === 0 ? 0 : Math.round((duplicated / total) * 10000) / 100,
    totalLines: total,
    duplicatedLines: duplicated,
    filesAnalyzed: files.length,
    filesSkipped: listed.skipped,
    affectedFiles: affected,
    blockCount: blocks.length,
    blocks,
  };
}

/**
 * @param {string} scanId Escaneo que aún tiene su directorio temporal.
 * @param {string} root Espacio de trabajo que se borrará tras el escaneo.
 */
export async function rememberDuplicates(scanId, root) {
  try {
    saved.set(String(scanId), await analyzeDuplicates(root));
  } catch {
    saved.set(String(scanId), emptyReport());
  }
}

/**
 * @param {string} scanId Id del escaneo.
 * @returns {object|null} El informe de bloques, si este proceso aún lo conserva.
 */
export function peekDuplicateReport(scanId) {
  return saved.get(String(scanId)) || null;
}

function emptyReport() {
  return {
    pending: true, percent: 0, totalLines: 0, duplicatedLines: 0,
    filesAnalyzed: 0, filesSkipped: 0, affectedFiles: [], blockCount: 0, blocks: [],
  };
}

async function collect(root) {
  const found = [];
  const stack = [root];
  while (stack.length > 0) {
    const dir = stack.pop();
    let entries = [];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (SKIP_DIRS.has(entry.name) || secretName(entry.name) || entry.isSymbolicLink()) {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && CODE.has(path.extname(entry.name).toLowerCase())) {
        found.push(path.relative(root, full).replaceAll("\\", "/"));
      }
    }
  }
  found.sort((left, right) => left.localeCompare(right));
  return { paths: found.slice(0, MAX_FILES), skipped: Math.max(0, found.length - MAX_FILES) };
}

async function readCode(root, relative) {
  try {
    const full = path.join(root, relative);
    const info = await stat(full);
    if (info.size === 0 || info.size > MAX_BYTES) {
      return null;
    }
    const body = await readFile(full, "utf8");
    if (body.includes("\0")) {
      return null;
    }
    const lines = [];
    body.split(/\r?\n/).forEach((row, index) => {
      const text = normalize(row);
      if (text) {
        lines.push({ number: index + 1, text });
      }
    });
    return lines.length > 0 ? { path: relative, lines } : null;
  } catch {
    return null;
  }
}

function windows(files) {
  const groups = new Map();
  for (const file of files) {
    for (let index = 0; index + WINDOW <= file.lines.length; index += 1) {
      const text = file.lines.slice(index, index + WINDOW).map((line) => line.text).join("\n");
      const key = hash(text);
      const group = groups.get(key) ?? [];
      group.push({ path: file.path, index });
      groups.set(key, group);
    }
  }
  return groups;
}

function mark(groups) {
  const marks = new Map();
  for (const group of groups.values()) {
    if (group.length < 2) {
      continue;
    }
    for (const hit of group) {
      const set = marks.get(hit.path) ?? new Set();
      for (let step = 0; step < WINDOW; step += 1) {
        set.add(hit.index + step);
      }
      marks.set(hit.path, set);
    }
  }
  return marks;
}

function rangesOf(files, marks) {
  const ranges = [];
  for (const file of files) {
    const marked = marks.get(file.path);
    if (!marked) {
      continue;
    }
    const indexes = [...marked].sort((left, right) => left - right);
    const chunks = [];
    for (const index of indexes) {
      const last = chunks.at(-1);
      if (last && index === last.at(-1) + 1) {
        last.push(index);
      } else {
        chunks.push([index]);
      }
    }
    for (const chunk of chunks) {
      if (chunk.length < WINDOW) {
        continue;
      }
      const first = file.lines[chunk[0]];
      const last = file.lines[chunk.at(-1)];
      const text = chunk.map((index) => file.lines[index]?.text ?? "").join("\n");
      ranges.push({ path: file.path, start: first.number, end: last.number, lines: chunk.length, key: hash(text) });
    }
  }
  return ranges;
}

function blocksOf(ranges) {
  const byKey = new Map();
  for (const range of ranges) {
    const group = byKey.get(range.key) ?? [];
    group.push(range);
    byKey.set(range.key, group);
  }
  return [...byKey.values()]
    .filter((group) => group.length > 1)
    .map((group) => ({
      lines: group[0].lines,
      occurrences: group
        .map((range) => ({ path: range.path, start: range.start, end: range.end }))
        .sort((left, right) => left.path.localeCompare(right.path) || left.start - right.start),
    }))
    .sort((left, right) => right.lines - left.lines);
}

function normalize(line) {
  const text = line.trim();
  if (!text || text === "{" || text === "}" || text === "});" || text === ");") {
    return "";
  }
  if (/^(\/\/|#|\*|\/\*|\*\/)/.test(text) || text.length > 240) {
    return "";
  }
  return text.replace(/\s+/g, " ");
}

function hash(text) {
  return createHash("sha256").update(text).digest("hex");
}

function secretName(name) {
  const lower = name.toLowerCase();
  return lower === ".env" || lower.endsWith(".key") || lower.endsWith(".pem")
    || lower.includes("secret") || lower.includes("credential") || lower.includes("password");
}
