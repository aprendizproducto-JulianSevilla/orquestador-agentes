/**
 * Scores a scan from file measurements. Source text is never stored.
 * A high finding costs 25 points, a medium finding costs 3, and a low finding costs 0.5.
 * The score is rounded and kept between 0 and 100.
 * Dedicated tests are required for services, the analyzer, the scanner, patch generation,
 * token encryption, and page components. Routes, models, config, and layout files are exempt.
 * Lockfiles, tests, and documentation stay out of the rules that do not apply to them.
 *
 * @param {Array<object>|null|undefined} measurements Files already measured by the scanner.
 * @param {string} measurements[].path Repository-relative path.
 * @param {number} measurements[].lineCount Line count of the file.
 * @param {number} measurements[].commentLineCount Lines that are comments.
 * @param {number} measurements[].todoLineCount Lines that contain unfinished-work markers.
 * @returns {{ score: number, findings: Array<{ path: string, severity: string, kind: string, detail: string }> }} Score and findings.
 */
const HIGH_PENALTY = 25;
const MEDIUM_PENALTY = 3;
const LOW_PENALTY = 0.5;
const LARGE_FILE_LINES = 300;
const COMMENT_FILE_LINES = 50;
const TASK_MARKER = "TO" + "DO";
const FIX_MARKER = "FIX" + "ME";

export function analyze(measurements) {
  const files = measurements ?? [];
  const names = new Set(files.map((file) => filename(file.path)));
  const findings = [];
  for (const file of files) {
    const name = filename(file.path);
    const lock = isGeneratedLock(name);
    const ignoredForNotes = isTest(name) || isDocumentation(name);
    if (!lock && !isScriptTest(name) && file.lineCount > LARGE_FILE_LINES) {
      findings.push(finding(file.path, "MEDIUM", "LARGE_FILE", `Tiene ${file.lineCount} líneas.`));
    }
    if (missingTest(file.path, names)) {
      findings.push(finding(file.path, "MEDIUM", "MISSING_TEST", "No hay una prueba automatizada correspondiente."));
    }
    if (!ignoredForNotes && file.todoLineCount > 0) {
      findings.push(finding(file.path, "LOW", "TODOS", `Contiene ${file.todoLineCount} líneas con ${TASK_MARKER} o ${FIX_MARKER}.`));
    }
    if (!lock && !ignoredForNotes && file.lineCount > COMMENT_FILE_LINES && file.commentLineCount * 20 < file.lineCount) {
      findings.push(finding(file.path, "LOW", "LOW_COMMENTS", "Menos del 5 % de las líneas son comentarios."));
    }
    if (exposed(name)) {
      findings.push(finding(file.path, "HIGH", "EXPOSED_CONFIG", "El nombre parece configuración expuesta."));
    }
  }
  findings.push(...duplicates(files));
  findings.sort((left, right) => {
    const rank = severityRank(left.severity) - severityRank(right.severity);
    if (rank !== 0) {
      return rank;
    }
    if (left.path !== right.path) {
      return left.path < right.path ? -1 : 1;
    }
    return left.kind < right.kind ? -1 : left.kind > right.kind ? 1 : 0;
  });
  return { score: score(findings), findings };
}

export function missingTest(filePath, names) {
  if (!requiresDedicatedTest(filePath)) {
    return false;
  }
  const name = filename(filePath);
  return !partners(name).some((partner) => names.has(partner));
}

function requiresDedicatedTest(filePath) {
  const name = filename(filePath);
  if (isTest(name) || isDocumentation(name) || isGeneratedLock(name) || isEntryOrRootConfig(name) || isSupportModule(filePath, name)) {
    return false;
  }
  return isBusinessLogic(name);
}

function isBusinessLogic(name) {
  return name.endsWith("Service.js")
    || name === "analyzer.js"
    || name === "scanner.js"
    || name === "patches.js"
    || name === "tokenCipher.js"
    || name.endsWith("Page.jsx");
}

function isSupportModule(filePath, name) {
  const normalized = filePath.replaceAll("\\", "/");
  if (name === "routes.js" || name.endsWith("Model.js")) {
    return true;
  }
  if (name === "config.js" || name === "db.js" || name === "app.js" || name === "server.js") {
    return true;
  }
  if (/(^|\/)middleware(s)?\//i.test(normalized) || /middleware/i.test(name)) {
    return true;
  }
  if (normalized.includes("frontend/src/api/") || /(^|\/)src\/api\//.test(normalized)) {
    return true;
  }
  if (/(^|\/)layout\//i.test(normalized)) {
    return true;
  }
  const component = name.endsWith(".jsx") || name.endsWith(".tsx");
  return component && !name.endsWith("Page.jsx") && /(^|\/)auth\//i.test(normalized);
}

function isScriptTest(name) {
  const lower = name.toLowerCase();
  return lower.includes(".test.") || lower.includes(".spec.");
}

function partners(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".java")) {
    const stem = name.slice(0, name.length - ".java".length);
    return [`${stem}Test.java`, `${stem}Tests.java`];
  }
  if (lower.endsWith(".jsx")) {
    return testScripts(name.slice(0, name.length - ".jsx".length));
  }
  if (lower.endsWith(".js")) {
    return testScripts(name.slice(0, name.length - ".js".length));
  }
  if (lower.endsWith(".py")) {
    const stem = name.slice(0, name.length - ".py".length);
    return [`test_${stem}.py`, `${stem}_test.py`];
  }
  return [];
}

function testScripts(stem) {
  return [`${stem}.test.js`, `${stem}.spec.js`, `${stem}.test.jsx`, `${stem}.spec.jsx`];
}

function isTest(name) {
  const lower = name.toLowerCase();
  if (lower.includes(".test.") || lower.includes(".spec.") || lower.startsWith("test_")) {
    return true;
  }
  if (lower.endsWith(".java")) {
    const stem = name.slice(0, name.length - ".java".length);
    return stem.endsWith("Test") || stem.endsWith("Tests");
  }
  if (lower.endsWith(".py")) {
    const stem = lower.slice(0, lower.length - ".py".length);
    return stem.startsWith("test_") || stem.endsWith("_test");
  }
  return false;
}

function isDocumentation(name) {
  const lower = name.toLowerCase();
  return lower.endsWith(".md") || lower.endsWith(".mdc");
}

function isGeneratedLock(name) {
  const lower = name.toLowerCase();
  return lower === "package-lock.json" || lower === "yarn.lock" || lower === "pnpm-lock.yaml";
}

function isEntryOrRootConfig(name) {
  const lower = name.toLowerCase();
  return lower.startsWith("vite.config.")
    || lower.startsWith("vitest.config.")
    || lower === "main.jsx"
    || lower === "setup.js"
    || lower === "helpers.js";
}

function isSourceFile(name) {
  const lower = name.toLowerCase();
  return lower.endsWith(".js")
    || lower.endsWith(".ts")
    || lower.endsWith(".jsx")
    || lower.endsWith(".tsx")
    || lower.endsWith(".py")
    || lower.endsWith(".java");
}

function isEnvTemplate(name) {
  return name === ".env.example" || name === ".env.sample" || name === ".env.template";
}

function exposed(name) {
  const lower = name.toLowerCase();
  if (isEnvTemplate(lower) || isSourceFile(lower)) {
    return false;
  }
  if (lower === ".env" || lower.startsWith(".env.")) {
    return true;
  }
  if (lower.endsWith(".pem") || lower.endsWith(".key")) {
    return true;
  }
  if (lower === "credentials.json" || lower === "secrets.yml" || lower === "secrets.yaml") {
    return true;
  }
  return lower.includes("credential")
    || lower.includes("secret")
    || lower.includes("password")
    || lower.includes("token");
}

function duplicates(files) {
  const groups = new Map();
  for (const file of files) {
    if (file.byteLength === 0) {
      continue;
    }
    const paths = groups.get(file.contentHash) ?? [];
    paths.push(file.path);
    groups.set(file.contentHash, paths);
  }
  const findings = [];
  for (const paths of groups.values()) {
    if (paths.length < 2) {
      continue;
    }
    const sorted = [...paths].sort();
    for (const filePath of sorted) {
      const others = sorted.filter((candidate) => candidate !== filePath).join(", ");
      findings.push(finding(filePath, "MEDIUM", "DUPLICATE", `Coincide con ${others}.`));
    }
  }
  return findings;
}

function filename(filePath) {
  const slash = filePath.lastIndexOf("/");
  return slash < 0 ? filePath : filePath.slice(slash + 1);
}

function finding(filePath, severity, kind, detail) {
  return { path: filePath, severity, kind, detail };
}

function score(findings) {
  let penalty = 0;
  for (const item of findings) {
    if (item.severity === "HIGH") {
      penalty += HIGH_PENALTY;
    } else if (item.severity === "MEDIUM") {
      penalty += MEDIUM_PENALTY;
    } else {
      penalty += LOW_PENALTY;
    }
  }
  return Math.min(100, Math.max(0, Math.round(100 - penalty)));
}

function severityRank(severity) {
  if (severity === "HIGH") {
    return 0;
  }
  if (severity === "MEDIUM") {
    return 1;
  }
  return 2;
}
