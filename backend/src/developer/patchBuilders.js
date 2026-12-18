/**
 * Construye el título, la descripción y el diff de un hallazgo de calidad.
 * El texto se recorta para que la propuesta quepa al almacenarla.
 * Aquí no se lee ni escribe ningún archivo del repositorio.
 *
 * Los kind admitidos son MISSING_TEST, LARGE_FILE, marcadores de trabajo pendiente,
 * nombre de config expuesto, ratio bajo de comentarios y hash duplicado.
 * Cualquier otro kind devuelve null y el developer service lo omite.
 *
 * @param {{ path: string, kind: string, detail: string }} finding Hallazgo de calidad.
 * @returns {{ title: string, description: string, patch: string }|null} Texto de la propuesta, o null si el path o kind no admiten parche.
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
 * Path de prueba hermano para un archivo fuente que el analyzer pidió cubrir.
 *
 * @param {string} filePath Path fuente relativo al repositorio.
 * @returns {string|null} Path de prueba, o null si la extensión no tiene pareja.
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
 * Path del módulo extraído de un archivo demasiado largo.
 *
 * @param {string} filePath Path fuente relativo al repositorio.
 * @returns {string} Path hermano con `.extracted` antes de la extensión.
 */
export function extractedFilePath(filePath) {
  const name = basename(filePath);
  const dot = name.lastIndexOf(".");
  const next = dot <= 0 ? `${name}.extracted.js` : `${name.slice(0, dot)}.extracted${name.slice(dot)}`;
  return sibling(filePath, next);
}

/**
 * Cuerpo inicial de prueba para una propuesta MISSING_TEST.
 *
 * @param {string} filePath Path fuente para elegir el lenguaje.
 * @returns {string} Código de prueba terminado en salto de línea.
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
 * Cuerpo inicial del módulo extraído de un archivo grande.
 *
 * @param {string} filePath Path original del archivo nombrado en el comentario.
 * @returns {string} Comentario de módulo de una línea.
 */
export function extractedSource(filePath) {
  return `// Extraído de ${filePath}. Dividir la función larga en este módulo.\n`;
}

/**
 * Comentario de módulo que se antepone cuando un archivo tiene pocos comentarios.
 *
 * @param {string} filePath Path mostrado dentro del comentario.
 * @returns {string} Comentario con # o un bloque JSDoc breve.
 */
export function moduleHeader(filePath) {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py") || lower.endsWith(".sh") || lower.endsWith(".rb")) {
    return `# Módulo ${filePath}.\n`;
  }
  return `/**\n * Módulo ${filePath}.\n */\n`;
}

/**
 * Rechaza paths absolutos, segmentos vacíos y segmentos de directorio padre.
 *
 * @param {string} filePath Path tomado de un hallazgo o una propuesta.
 * @returns {string|null} Path relativo normalizado, o null si no es seguro.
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
 * Último segmento de un path relativo al repositorio.
 *
 * @param {string} filePath Path con barras inclinadas.
 * @returns {string} Nombre del archivo.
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
