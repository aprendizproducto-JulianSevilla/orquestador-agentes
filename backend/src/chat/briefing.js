/**
 * Builds the three chat replies from a finished scan and its quality audit.
 * Counts, letters, and file names come from those records.
 * A missing audit does not invent a score.
 * Coverage counts source files that have a partner test, the same rule as the quality screen.
 * Citations use line 1 because the scan does not keep source text.
 */
const SOURCE = /\.(js|jsx|ts|tsx|py|java)$/i;
const EXTENSIONS = {
  js: "JavaScript",
  jsx: "JavaScript",
  ts: "TypeScript",
  tsx: "TypeScript",
  py: "Python",
  java: "Java",
  css: "CSS",
  md: "Markdown",
};

/**
 * @param {{ project: object, scan: object, audit: object|null }} input Stored project, scan, and audit.
 * @returns {Array<{ agent: string, content: string, citations: object[] }>} Coordinador, Dev, and QA.
 */
export function buildBriefing({ project, scan, audit }) {
  const paths = scan.paths || [];
  const findings = audit?.findings || [];
  return [
    { agent: "COORDINATOR", content: coordinatorText(project, scan, paths), citations: cite(paths, paths) },
    { agent: "DEVELOPER", content: developerText(paths, findings), citations: cite(paths, longPaths(findings, paths)) },
    { agent: "QA", content: qaText(paths, audit), citations: cite(paths, findings.map((item) => item.path)) },
  ];
}

function coordinatorText(project, scan, paths) {
  const read = Number(scan.filesRead) || 0;
  const skipped = Number(scan.filesSkipped) || 0;
  const total = read + skipped;
  const indexed = `${read} de ${total} archivos leídos`;
  return [
    `Como coordinador, el proyecto ${project.owner}/${project.name} (rama ${project.branch}) está escaneado.`,
    indexed + ".",
    `Lenguajes: ${languages(paths)}.`,
    `Estructura: ${folders(paths)}.`,
    "Estado: completado.",
  ].join(" ");
}

function developerText(paths, findings) {
  const long = findings.filter((item) => item.kind === "LARGE_FILE");
  const longText = long.length === 0
    ? "No hay archivos de más de 300 líneas en los hallazgos."
    : `Archivos de más de 300 líneas: ${long.slice(0, 5).map((item) => `${item.path} (${item.detail})`).join("; ")}.`;
  const debt = findings.length === 0
    ? "El analizador no registró deuda técnica."
    : `Deuda técnica: ${findings.length} hallazgos.`;
  return `Como Dev, los módulos principales son ${folders(paths)}. ${longText} ${debt} No escribo en main.`;
}

function qaText(paths, audit) {
  if (!audit || typeof audit.score !== "number") {
    return "Como QA, este escaneo todavía no tiene una auditoría, así que no hay puntuación ni hallazgos.";
  }
  const tips = ranked(audit.findings || []).slice(0, 3).map((item) => `${item.path}: ${item.detail}`);
  const priority = tips.length === 0 ? "No hay recomendaciones prioritarias." : `Prioridad: ${tips.join(" ")}`;
  return `Como QA, la puntuación es ${audit.score} de 100, letra ${letter(audit.score)}. ${coverageText(paths)} Hallazgos: ${severityText(audit.findings || [])}. ${priority}`;
}

function languages(paths) {
  if (paths.length === 0) {
    return "sin archivos para clasificar";
  }
  const counts = new Map();
  for (const filePath of paths) {
    const ext = filePath.split(".").pop().toLowerCase();
    const name = EXTENSIONS[ext] || "Otros";
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 3)
    .map(([name, count]) => `${name} (${count})`)
    .join(", ");
}

function folders(paths) {
  if (paths.length === 0) {
    return "sin carpetas indexadas";
  }
  const counts = new Map();
  for (const filePath of paths) {
    const parts = filePath.split(/[/\\]/);
    const top = parts.length > 1 ? parts[0] : "(raíz)";
    counts.set(top, (counts.get(top) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, 4)
    .map(([name, count]) => `${name} (${count})`)
    .join(", ");
}

function letter(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "E";
}

function coverageText(paths) {
  const names = new Set(paths.map((filePath) => filePath.split(/[/\\]/).pop()));
  const sources = paths.filter((filePath) => SOURCE.test(filePath) && !isTest(filePath));
  if (sources.length === 0) {
    return "Cobertura estimada: no hay archivos fuente indexados.";
  }
  const passing = sources.filter((filePath) => hasPartner(filePath, names)).length;
  const percent = Math.round((passing * 100) / sources.length);
  return `Cobertura estimada: ${passing} de ${sources.length} archivos fuente tienen una prueba (${percent}%).`;
}

function severityText(findings) {
  const high = findings.filter((item) => item.severity === "HIGH");
  const critica = high.filter((item) => item.kind === "EXPOSED_CONFIG").length;
  const alta = high.length - critica;
  const media = findings.filter((item) => item.severity === "MEDIUM").length;
  const baja = findings.filter((item) => item.severity === "LOW").length;
  return `${critica} crítica, ${alta} alta, ${media} media, ${baja} baja`;
}

function ranked(findings) {
  const order = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return [...findings].sort((left, right) => (order[left.severity] ?? 3) - (order[right.severity] ?? 3));
}

function longPaths(findings, paths) {
  const long = findings.filter((item) => item.kind === "LARGE_FILE").map((item) => item.path);
  return long.length > 0 ? long : paths;
}

function cite(allowed, candidates) {
  const known = new Set(allowed);
  const chosen = [];
  for (const filePath of candidates) {
    if (known.has(filePath) && !chosen.includes(filePath)) {
      chosen.push(filePath);
    }
    if (chosen.length === 3) {
      break;
    }
  }
  return chosen.map((filePath) => ({ path: filePath, line: 1 }));
}

function isTest(filePath) {
  const base = filePath.split(/[/\\]/).pop() || "";
  return base.includes(".test.") || base.includes(".spec.") || base.startsWith("test_");
}

function hasPartner(filePath, names) {
  const base = filePath.split(/[/\\]/).pop() || filePath;
  const stem = base.replace(/\.(jsx|tsx|js|ts|py|java)$/i, "");
  return [`${stem}.test.js`, `${stem}.test.jsx`, `${stem}.spec.js`, `${stem}Test.java`].some((name) => names.has(name));
}
