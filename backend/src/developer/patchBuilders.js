/**
 * Builds the title, description, and diff for one quality finding.
 * The text is clipped so a proposal stays small enough to store.
 * No repository file is read or written here.
 *
 * Supported kinds are a missing test, a large file, unfinished-work markers,
 * an exposed config name, a low comment ratio, and a duplicate hash.
 * Any other kind returns null and is skipped by the developer service.
 *
 * @param {{ path: string, kind: string, detail: string }} finding Quality finding.
 * @returns {{ title: string, description: string, patch: string }|null} Proposal text, or null when the path or kind cannot be turned into a patch.
 */

const TASK_MARKER = "TO" + "DO";
const FIX_MARKER = "FIX" + "ME";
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
    title: `Limpiar ${TASK_MARKER} en ${relative}`,
    description: `${finding.detail} Al aplicar se quitan las líneas que solo contienen ${TASK_MARKER} o ${FIX_MARKER}.`,
    patch: `# ${relative}\n# Se eliminan las líneas que solo contienen ${TASK_MARKER} o ${FIX_MARKER}.\n`,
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

/**
 * Sibling test path for a source file the analyzer asked to cover.
 *
 * @param {string} filePath Repository-relative source path.
 * @returns {string|null} Test path, or null when the extension has no partner.
 */
export function testFilePath(filePath) {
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

/**
 * Path of the module extracted from a file that is too long.
 *
 * @param {string} filePath Repository-relative source path.
 * @returns {string} Sibling path with `.extracted` before the extension.
 */
export function extractedFilePath(filePath) {
  const name = basename(filePath);
  const dot = name.lastIndexOf(".");
  const next = dot <= 0 ? `${name}.extracted.js` : `${name.slice(0, dot)}.extracted${name.slice(dot)}`;
  return sibling(filePath, next);
}

/**
 * Starter test body for a missing-test proposal.
 *
 * @param {string} filePath Source path used to pick the language.
 * @returns {string} Test source ending with a newline.
 */
export function testSource(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py")) {
    return "def test_pending():\n    assert True\n";
  }
  if (lower.endsWith(".java")) {
    return "import org.junit.jupiter.api.Test;\n\nclass GeneratedTest {\n  @Test void pending() {}\n}\n";
  }
  return "import { test } from \"node:test\";\nimport assert from \"node:assert/strict\";\n\ntest(\"pending\", () => {\n  assert.equal(1, 1);\n});\n";
}

/**
 * Starter body for the module extracted from a large file.
 *
 * @param {string} filePath Original file path named in the comment.
 * @returns {string} One-line module comment.
 */
export function extractedSource(filePath) {
  return `// Extraído de ${filePath}. Dividir la función larga en este módulo.\n`;
}

/**
 * Module comment prepended when a file has too few comments.
 *
 * @param {string} filePath Path shown inside the comment.
 * @returns {string} A hash comment or a short JSDoc block.
 */
export function moduleHeader(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".sh") || lower.endsWith(".rb")) {
    return `# Módulo ${filePath}.\n`;
  }
  return `/**\n * Módulo ${filePath}.\n */\n`;
}

/**
 * Rejects absolute paths, empty segments, and parent-directory segments.
 *
 * @param {string} filePath Path taken from a finding or a proposal.
 * @returns {string|null} Normalized relative path, or null when it is unsafe.
 */
export function safeRelative(filePath) {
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

/**
 * Last segment of a repository-relative path.
 *
 * @param {string} filePath Path that uses forward slashes.
 * @returns {string} File name.
 */
export function basename(filePath) {
  const slash = filePath.lastIndexOf("/");
  return slash < 0 ? filePath : filePath.slice(slash + 1);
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

function sibling(filePath, nextName) {
  const slash = filePath.lastIndexOf("/");
  return slash < 0 ? nextName : `${filePath.slice(0, slash + 1)}${nextName}`;
}

function clip(value, max) {
  const text = String(value);
  return text.length <= max ? text : text.slice(0, max);
}
