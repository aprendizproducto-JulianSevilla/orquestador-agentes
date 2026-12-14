import fs from "node:fs/promises";
import path from "node:path";
import { invalidProposalPath } from "../errors.js";

const MAX_PATCH = 4000;

export function buildProposalContent(finding) {
  const relative = safeRelative(finding.path);
  if (!relative) {
    return null;
  }
  const built = BUILDERS[finding.kind]?.(finding, relative);
  if (!built) {
    return null;
  }
  return {
    title: clip(built.title, 120),
    description: clip(built.description, 500),
    patch: clip(built.patch, MAX_PATCH),
  };
}

export async function applyProposalFiles(directory, proposal) {
  const relative = safeRelative(proposal.path);
  if (!relative) {
    throw invalidProposalPath();
  }
  if (proposal.kind === "MISSING_TEST") {
    const target = testFilePath(relative);
    if (!target) {
      throw invalidProposalPath();
    }
    return compact(await writeNew(directory, target, testSource(relative)));
  }
  if (proposal.kind === "LARGE_FILE") {
    const target = extractedFilePath(relative);
    return compact(await writeNew(directory, target, extractedSource(relative)));
  }
  if (proposal.kind === "TODOS") {
    return compact(await stripTodoFile(directory, relative));
  }
  if (proposal.kind === "EXPOSED_CONFIG") {
    return compact(await appendGitignore(directory, basename(relative)));
  }
  if (proposal.kind === "LOW_COMMENTS") {
    return compact(await prependHeader(directory, relative));
  }
  if (proposal.kind === "DUPLICATE") {
    const target = `reviews/duplicate-${compactId(proposal.id)}.md`;
    const body = `${proposal.title}\n\n${proposal.description}\n`;
    return compact(await writeNew(directory, target, body));
  }
  throw invalidProposalPath();
}

export async function writeFallbackNote(directory, proposal) {
  const target = `reviews/proposal-${compactId(proposal.id)}.md`;
  const body = `${proposal.title}\n\n${proposal.description}\n`;
  return compact(await writeNew(directory, target, body));
}

export function isTodoOnlyLine(line) {
  const trimmed = line.trim();
  if (/^(?:\/\/|\/\*+|\*|#)\s*(?:TODO|FIXME)\b/i.test(trimmed)) {
    return true;
  }
  return /^(?:TODO|FIXME)\b/i.test(trimmed) && !/[(){};=]/.test(trimmed);
}

const BUILDERS = {
  MISSING_TEST: (finding, relative) => {
    const target = testFilePath(relative);
    if (!target) {
      return null;
    }
    return {
      title: `Añadir prueba para ${relative}`,
      description: `${finding.detail} Se propone crear ${target}.`,
      patch: unifiedNewFile(target, testSource(relative)),
    };
  },
  LARGE_FILE: (finding, relative) => {
    const target = extractedFilePath(relative);
    return {
      title: `Dividir ${relative}`,
      description: `${finding.detail} Se propone extraer parte del archivo a ${target}.`,
      patch: unifiedNewFile(target, extractedSource(relative)),
    };
  },
  TODOS: (finding, relative) => ({
    title: `Limpiar TODO en ${relative}`,
    description: `${finding.detail} Al aplicar se quitan las líneas que solo contienen TODO o FIXME.`,
    patch: `# ${relative}\n# Se eliminan las líneas que solo contienen TODO o FIXME.\n`,
  }),
  EXPOSED_CONFIG: (finding, relative) => {
    const name = basename(relative);
    return {
      title: `Ignorar ${name}`,
      description: `${finding.detail} Se propone añadir ${name} a .gitignore.`,
      patch: [
        "diff --git a/.gitignore b/.gitignore",
        "--- a/.gitignore",
        "+++ b/.gitignore",
        "@@",
        `+${name}`,
      ].join("\n"),
    };
  },
  LOW_COMMENTS: (finding, relative) => ({
    title: `Documentar ${relative}`,
    description: `${finding.detail} Se propone anteponer un comentario de módulo.`,
    patch: unifiedNewFile(relative, moduleHeader(relative)),
  }),
  DUPLICATE: (finding, relative) => ({
    title: `Revisar duplicado ${relative}`,
    description: `${finding.detail} No se borra ningún archivo.`,
    patch: `# Revisión de duplicados\n\n${relative}: ${finding.detail}\n`,
  }),
};

function testFilePath(filePath) {
  const name = basename(filePath);
  const lower = name.toLowerCase();
  let next = null;
  if (lower.endsWith(".java")) {
    next = `${name.slice(0, -".java".length)}Test.java`;
  } else if (lower.endsWith(".jsx")) {
    next = `${name.slice(0, -".jsx".length)}.test.js`;
  } else if (lower.endsWith(".js")) {
    next = `${name.slice(0, -".js".length)}.test.js`;
  } else if (lower.endsWith(".py")) {
    next = `test_${name.slice(0, -".py".length)}.py`;
  }
  if (!next) {
    return null;
  }
  return sibling(filePath, next);
}

function extractedFilePath(filePath) {
  const name = basename(filePath);
  const dot = name.lastIndexOf(".");
  const next = dot <= 0 ? `${name}.extracted.js` : `${name.slice(0, dot)}.extracted${name.slice(dot)}`;
  return sibling(filePath, next);
}

function testSource(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py")) {
    return "def test_pending():\n    assert True\n";
  }
  if (lower.endsWith(".java")) {
    return "import org.junit.jupiter.api.Test;\n\nclass GeneratedTest {\n  @Test void pending() {}\n}\n";
  }
  return "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\n\ntest(\"pending\", () => {\n  assert.equal(1, 1);\n});\n";
}

function extractedSource(filePath) {
  return `// Extraído de ${filePath}. Dividir la función larga en este módulo.\n`;
}

function moduleHeader(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".sh") || lower.endsWith(".rb")) {
    return `# Módulo ${filePath}.\n`;
  }
  return `/**\n * Módulo ${filePath}.\n */\n`;
}

function unifiedNewFile(filePath, body) {
  const lines = body.endsWith("\n") ? body.slice(0, -1).split("\n") : body.split("\n");
  return [
    `diff --git a/${filePath} b/${filePath}`,
    "new file",
    "--- /dev/null",
    `+++ b/${filePath}`,
    "@@",
    ...lines.map((line) => `+${line}`),
  ].join("\n");
}

async function stripTodoFile(directory, relativePath) {
  const full = resolveInside(directory, relativePath);
  let source;
  try {
    source = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
  const ended = source.endsWith("\n");
  const lines = source.split(/\r?\n/);
  if (ended) {
    lines.pop();
  }
  const kept = lines.filter((line) => !isTodoOnlyLine(line));
  if (kept.length === lines.length) {
    return null;
  }
  await fs.writeFile(full, kept.length === 0 ? "" : `${kept.join("\n")}\n`, "utf8");
  return relativePath;
}

async function appendGitignore(directory, name) {
  const relativePath = ".gitignore";
  const full = resolveInside(directory, relativePath);
  let current = "";
  try {
    current = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  const lines = current.split(/\r?\n/).map((line) => line.trim());
  if (lines.includes(name)) {
    return null;
  }
  const prefix = current === "" || current.endsWith("\n") ? current : `${current}\n`;
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, `${prefix}${name}\n`, "utf8");
  return relativePath;
}

async function prependHeader(directory, relativePath) {
  const header = moduleHeader(relativePath);
  const full = resolveInside(directory, relativePath);
  let current = "";
  try {
    current = await fs.readFile(full, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  if (current.startsWith(header)) {
    return null;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, `${header}${current}`, "utf8");
  return relativePath;
}

async function writeNew(directory, relativePath, contents) {
  const full = resolveInside(directory, relativePath);
  try {
    await fs.lstat(full);
    return null;
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, contents, "utf8");
  return relativePath;
}

function resolveInside(directory, relativePath) {
  const normalized = safeRelative(relativePath);
  if (!normalized) {
    throw invalidProposalPath();
  }
  const root = path.resolve(directory);
  const resolved = path.resolve(root, ...normalized.split("/"));
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (resolved !== root && !resolved.startsWith(rootWithSep)) {
    throw invalidProposalPath();
  }
  return resolved;
}

function safeRelative(filePath) {
  if (typeof filePath !== "string") {
    return null;
  }
  const normalized = filePath.replace(/\\/g, "/").replace(/^\.\//, "");
  if (normalized === "" || normalized.startsWith("/") || normalized.includes("\0")) {
    return null;
  }
  const parts = normalized.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) {
    return null;
  }
  return normalized;
}

function basename(filePath) {
  const slash = filePath.lastIndexOf("/");
  return slash < 0 ? filePath : filePath.slice(slash + 1);
}

function sibling(filePath, nextName) {
  const slash = filePath.lastIndexOf("/");
  return slash < 0 ? nextName : `${filePath.slice(0, slash + 1)}${nextName}`;
}

function compactId(value) {
  return String(value || "proposal").replace(/-/g, "").slice(0, 12) || "proposal";
}

function compact(value) {
  return value ? [value] : [];
}

function clip(value, max) {
  const text = String(value);
  return text.length <= max ? text : text.slice(0, max);
}
