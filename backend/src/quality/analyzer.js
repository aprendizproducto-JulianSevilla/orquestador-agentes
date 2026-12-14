const HIGH_PENALTY = 15;
const MEDIUM_PENALTY = 8;
const LOW_PENALTY = 3;
const LARGE_FILE_LINES = 300;
const COMMENT_FILE_LINES = 50;

export function analyze(measurements) {
  const files = measurements ?? [];
  const names = new Set(files.map((file) => filename(file.path)));
  const findings = [];
  for (const file of files) {
    if (file.lineCount > LARGE_FILE_LINES) {
      findings.push(finding(file.path, "MEDIUM", "LARGE_FILE", `Tiene ${file.lineCount} líneas.`));
    }
    if (missingTest(file.path, names)) {
      findings.push(finding(file.path, "MEDIUM", "MISSING_TEST", "No hay una prueba automatizada correspondiente."));
    }
    if (file.todoLineCount > 0) {
      findings.push(finding(file.path, "LOW", "TODOS", `Contiene ${file.todoLineCount} líneas con TODO o FIXME.`));
    }
    if (file.lineCount > COMMENT_FILE_LINES && file.commentLineCount * 20 < file.lineCount) {
      findings.push(finding(file.path, "LOW", "LOW_COMMENTS", "Menos del 5 % de las líneas son comentarios."));
    }
    if (exposed(filename(file.path))) {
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
  const name = filename(filePath);
  if (isTest(name) || partners(name).length === 0) {
    return false;
  }
  return !partners(name).some((partner) => names.has(partner));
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
  if (lower.endsWith(".java")) {
    const stem = name.slice(0, name.length - ".java".length);
    return stem.endsWith("Test") || stem.endsWith("Tests");
  }
  if (lower.endsWith(".test.js") || lower.endsWith(".spec.js") || lower.endsWith(".test.jsx") || lower.endsWith(".spec.jsx")) {
    return true;
  }
  if (lower.endsWith(".py")) {
    const stem = lower.slice(0, lower.length - ".py".length);
    return stem.startsWith("test_") || stem.endsWith("_test");
  }
  return false;
}

function exposed(name) {
  const lower = name.toLowerCase();
  if (lower === ".env.example"
    || lower === ".env.sample"
    || lower === "credentials.json"
    || lower === "secrets.yml"
    || lower === "secrets.yaml") {
    return true;
  }
  return lower.includes("credential") || lower.includes("secret") || lower.includes("password");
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
  return Math.max(0, 100 - penalty);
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
