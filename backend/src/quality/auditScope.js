/**
 * Decides which files the static audit may score.
 * Generated files, tests, and docs skip the noisy rules.
 * A direct test is required only for services, pages, and the audit engines.
 * Routes, models, and api wrappers are covered by a test of the same domain.
 * Exposed configuration is a data file, not a source module.
 */
const SOURCE = /\.(js|jsx|py|java)$/i;
const TEST_FILE = /\.(test|spec)\./i;
const CONFIG_DATA = /\.(json|ya?ml|ini|properties)$/i;
const SECRET_WORD = /secret|credential|password/i;
const CRITICAL = new Set(["analyzer.js", "scanner.js", "criteriaAuditor.js", "duplicatesAnalyzer.js"]);

/**
 * @param {string} filePath Path relative to the scanned root.
 * @returns {boolean} True for lockfiles, config, entrypoints, and test helpers.
 */
export function isEnvironmentArtifact(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized).toLowerCase();
  if (["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "vite-env.d.ts", "main.jsx", "main.tsx"].includes(name)) {
    return true;
  }
  if (/\.config\.(js|ts)$/i.test(name)) {
    return true;
  }
  return /(^|\/)(test|__tests__)\//i.test(normalized);
}

/**
 * @param {string} filePath Path relative to the scanned root.
 * @returns {boolean} True when size and missing-test rules do not apply.
 */
export function skipsSizeRule(filePath) {
  return isEnvironmentArtifact(filePath);
}

/**
 * @param {string} filePath Path relative to the scanned root.
 * @returns {boolean} True when comment and task-marker rules do not apply.
 */
export function skipsMarkerRule(filePath) {
  return isEnvironmentArtifact(filePath) || isTestFile(filePath) || isDocFile(filePath);
}

/**
 * @param {string} filePath Path relative to the scanned root.
 * @param {string[]} paths Every path in the same scan.
 * @returns {boolean} True when this source file still needs a test.
 */
export function sourceNeedsTest(filePath, paths) {
  const name = filename(filePath);
  if (!SOURCE.test(name) || isTestFile(filePath) || isEnvironmentArtifact(filePath)) {
    return false;
  }
  if (isCritical(name)) {
    return !hasDirectPartner(name, paths);
  }
  if (isThinWrapper(filePath)) {
    return !domainCovered(filePath, paths);
  }
  return false;
}

/**
 * @param {string} name File name, not a directory.
 * @returns {boolean} True for config or data whose name is a secret.
 */
export function isExposedConfig(name) {
  const lower = name.toLowerCase();
  if (lower === ".env.example" || lower === ".env.sample" || lower === ".env.template") {
    return false;
  }
  if (SOURCE.test(lower) || /\.(tsx?|mjs|cjs)$/i.test(lower)) {
    return false;
  }
  const envOrKey = lower === ".env" || lower.startsWith(".env.") || lower.endsWith(".pem") || lower.endsWith(".key");
  if (envOrKey) {
    return true;
  }
  return CONFIG_DATA.test(lower) && SECRET_WORD.test(lower);
}

/**
 * Records Node engine and CI node-version without keeping the file text.
 * @param {string} filePath Relative path.
 * @param {Buffer|string} bytes File bytes already read for the scan.
 * @param {{ engines?: string, workflow?: string }} evidence Mutable note.
 */
export function noteNodeFile(filePath, bytes, evidence) {
  const normalized = normalize(filePath);
  const text = Buffer.isBuffer(bytes) ? bytes.toString("utf8") : String(bytes);
  if (normalized.endsWith("package.json")) {
    try {
      const parsed = JSON.parse(text);
      if (parsed?.engines?.node) {
        evidence.engines = String(parsed.engines.node);
      }
    } catch {
      // A package.json that is not JSON does not declare an engine.
    }
  }
  if (normalized.includes(".github/workflows/") && /\.ya?ml$/i.test(normalized)) {
    const match = text.match(/node-version:\s*["']?(\d+(?:\.\d+)*)/);
    if (match) {
      evidence.workflow = match[1];
    }
  }
}

/**
 * @param {{ engines?: string, workflow?: string }|null|undefined} evidence Captured Node pins.
 * @returns {boolean|null} True, false, or null when nothing was declared.
 */
export function node22Ok(evidence) {
  if (!evidence?.engines && !evidence?.workflow) {
    return null;
  }
  if (engineAllows22(evidence.engines) || majorIs22(evidence.workflow)) {
    return true;
  }
  return false;
}

const KIND_FROM_TITLE = {
  "Archivo demasiado grande": "LARGE_FILE",
  "Falta la prueba": "MISSING_TEST",
  "Marcador pendiente": "TODOS",
  "Pocos comentarios": "LOW_COMMENTS",
  "Configuración expuesta": "EXPOSED_CONFIG",
  "Contenido duplicado": "DUPLICATE",
};

/** Keeps a stored finding only when the current scope still accepts that path and kind. */
export function findingApplies(finding, paths = []) {
  const filePath = finding?.path || String(finding?.location || "").replace(/:\d+$/, "");
  const kind = finding?.kind || KIND_FROM_TITLE[finding?.title] || "";
  if (!filePath || !kind) return true;
  if (kind === "EXPOSED_CONFIG") return isExposedConfig(filename(filePath));
  if (kind === "MISSING_TEST") return sourceNeedsTest(filePath, paths);
  if (kind === "TODOS" || kind === "LOW_COMMENTS") return !skipsMarkerRule(filePath);
  if (kind === "LARGE_FILE" || kind === "DUPLICATE") return !skipsSizeRule(filePath);
  return true;
}

function isCritical(name) {
  return CRITICAL.has(name) || /Service\.js$/i.test(name) || /Page\.jsx$/i.test(name);
}

function isThinWrapper(filePath) {
  const name = filename(filePath);
  const normalized = normalize(filePath);
  return name === "routes.js" || /Model\.js$/i.test(name) || /\/api\/[^/]+\.jsx?$/i.test(normalized);
}

function domainCovered(filePath, paths) {
  const normalized = normalize(filePath);
  const dir = normalized.includes("/") ? normalized.slice(0, normalized.lastIndexOf("/")) : "";
  const folder = dir.split("/").pop() || "";
  const folderStem = folder.replace(/s$/i, "").toLowerCase();
  const stem = filename(filePath).replace(/\.jsx?$/i, "").replace(/(Model|Service)$/i, "").toLowerCase();
  return paths.some((candidate) => {
    if (!isTestFile(candidate)) {
      return false;
    }
    const candidatePath = normalize(candidate);
    const candidateName = filename(candidate);
    if (dir && (candidatePath === dir || candidatePath.startsWith(`${dir}/`))) {
      return true;
    }
    if (/^api\.(test|spec)\.(js|jsx)$/i.test(candidateName) && (filename(filePath) === "routes.js" || normalized.includes("/api/"))) {
      return true;
    }
    const probe = candidateName.replace(/\.(test|spec)\.(js|jsx)$/i, "").toLowerCase();
    return (folderStem && probe.includes(folderStem)) || (stem && probe.includes(stem));
  });
}

function hasDirectPartner(name, paths) {
  const names = new Set(paths.map((item) => filename(item)));
  return partnerNames(name).some((partner) => names.has(partner));
}

function partnerNames(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jsx")) {
    return testScripts(name.slice(0, -4));
  }
  if (lower.endsWith(".js")) {
    return testScripts(name.slice(0, -3));
  }
  if (lower.endsWith(".java")) {
    return [`${name.slice(0, -5)}Test.java`];
  }
  if (lower.endsWith(".py")) {
    const stem = name.slice(0, -3);
    return [`test_${stem}.py`, `${stem}_test.py`];
  }
  return [];
}

function testScripts(stem) {
  return [`${stem}.test.js`, `${stem}.spec.js`, `${stem}.test.jsx`, `${stem}.spec.jsx`];
}

function isTestFile(filePath) {
  const name = filename(filePath);
  const lower = name.toLowerCase();
  return TEST_FILE.test(lower) || lower.startsWith("test_") || /Test\.java$/i.test(name) || /(^|\/)(test|__tests__)\//i.test(normalize(filePath));
}

function isDocFile(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized).toLowerCase();
  return name === "readme.md" || normalized.startsWith("docs/") || normalized.includes("/docs/") || normalized.includes(".cursor/rules/");
}

function engineAllows22(value) {
  if (!value) {
    return false;
  }
  return />=\s*22(\D|$)/.test(value) || /\^22(\D|$)/.test(value) || /^22(\.|$)/.test(value.trim());
}

function majorIs22(value) {
  const match = String(value || "").match(/^(\d+)/);
  return Boolean(match && Number(match[1]) === 22);
}

function normalize(filePath) {
  return String(filePath || "").replaceAll("\\", "/");
}

function filename(filePath) {
  const normalized = normalize(filePath);
  const slash = normalized.lastIndexOf("/");
  return slash < 0 ? normalized : normalized.slice(slash + 1);
}
