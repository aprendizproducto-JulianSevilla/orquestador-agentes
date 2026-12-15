/**
 * Scores a scan from file measurements. Source text is never stored.
 * A high finding costs 15 points, a medium finding costs 8, and a low finding costs 3.
 * The score is rounded and kept between 0 and 100.
 * Every .js, .jsx, .py, and .java file that is not a test needs a partner test.
 * A name that contains secret, credential, or password is exposed configuration.
 * Large files, task markers, and thin comments apply to every measured file.
 *
 * @param {Array<object>|null|undefined} measurements Files already measured by the scanner.
 * @returns {{ score: number, findings: object[] }} Score and findings.
 */
const HIGH_PENALTY = 15;
const MEDIUM_PENALTY = 8;
const LOW_PENALTY = 3;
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
    if (file.lineCount > LARGE_FILE_LINES) {
      findings.push(finding(file.path, "MEDIUM", "LARGE_FILE", `Tiene ${file.lineCount} líneas.`));
    }
    if (missingTest(file.path, names)) {
      findings.push(finding(file.path, "MEDIUM", "MISSING_TEST", "No hay una prueba automatizada correspondiente."));
    }
    if (file.todoLineCount > 0) {
      findings.push(finding(file.path, "LOW", "TODOS", todoDetail(file)));
    }
    if (file.lineCount > COMMENT_FILE_LINES && file.commentLineCount * 20 < file.lineCount) {
      findings.push(finding(file.path, "LOW", "LOW_COMMENTS", "Menos del 5 % de las líneas son comentarios."));
    }
    if (exposed(name)) {
      findings.push(finding(file.path, "HIGH", "EXPOSED_CONFIG", "El nombre parece configuración expuesta."));
    }
  }
  findings.push(...duplicates(files));
  findings.sort(byFinding);
  return { score: score(findings), findings };
}

/**
 * @param {string} filePath Repository-relative path.
 * @param {Set<string>} names File names present in the same scan.
 * @returns {boolean} True when a source file has no partner test.
 */
export function missingTest(filePath, names) {
  const name = filename(filePath);
  if (!isAuditedSource(name) || isTest(name)) {
    return false;
  }
  return !partners(name).some((partner) => names.has(partner));
}

function isAuditedSource(name) {
  const lower = name.toLowerCase();
  return lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".py") || lower.endsWith(".java");
}

function partners(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".java")) {
    const stem = name.slice(0, name.length - ".java".length);
    return [`${stem}Test.java`];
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
    return name.slice(0, name.length - ".java".length).endsWith("Test");
  }
  if (lower.endsWith(".py")) {
    const stem = lower.slice(0, lower.length - ".py".length);
    return stem.startsWith("test_") || stem.endsWith("_test");
  }
  return false;
}

function exposed(name) {
  const lower = name.toLowerCase();
  if (lower === ".env.example" || lower === ".env.sample" || lower === ".env.template") {
    return false;
  }
  if (lower === ".env" || lower.startsWith(".env.") || lower.endsWith(".pem") || lower.endsWith(".key")) {
    return true;
  }
  if (lower === "credentials.json" || lower === "secrets.yml" || lower === "secrets.yaml") {
    return true;
  }
  return lower.includes("secret") || lower.includes("credential") || lower.includes("password");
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

function todoDetail(file) {
  const lines = Array.isArray(file.markerLines) ? file.markerLines : [];
  const where = lines.length > 0 ? ` Línea ${lines[0]}.` : "";
  return `Contiene ${file.todoLineCount} líneas con ${TASK_MARKER} o ${FIX_MARKER}.${where}`;
}

function filename(filePath) {
  const slash = Math.max(filePath.lastIndexOf("/"), filePath.lastIndexOf("\\"));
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

function byFinding(left, right) {
  const rank = severityRank(left.severity) - severityRank(right.severity);
  if (rank !== 0) {
    return rank;
  }
  if (left.path !== right.path) {
    return left.path < right.path ? -1 : 1;
  }
  return left.kind < right.kind ? -1 : left.kind > right.kind ? 1 : 0;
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
