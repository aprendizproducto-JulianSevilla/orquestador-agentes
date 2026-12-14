/**
 * Derives the quality screen from the stored score, findings, and indexed paths.
 * The letter uses the score bands. Coverage counts source files that have a partner test.
 * Debt turns each finding into minutes: a high finding is 4 hours, a medium one is 1 hour, and a low one is 15 minutes.
 *
 * @param {number} score Analyzer score from 0 to 100.
 * @returns {string} Letter from A to E.
 */
const SOURCE = /\.(js|jsx|ts|tsx|py|java)$/i;

export function letterGrade(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "E";
}

export function coverageFromPaths(paths) {
  const files = paths || [];
  const names = new Set(files.map((path) => path.split("/").pop()));
  const sources = files.filter((path) => SOURCE.test(path) && !isTestFile(path));
  if (sources.length === 0) {
    return { percent: 0, passing: 0 };
  }
  const passing = sources.filter((path) => hasPartner(path, names)).length;
  return { percent: Math.round((passing * 100) / sources.length), passing };
}

export function duplicatePercent(findings, filesRead) {
  if (!filesRead) {
    return 0;
  }
  const copies = findings.filter((finding) => finding.kind === "DUPLICATE").length;
  return Math.round((copies * 100) / filesRead);
}

export function debtLabel(findings) {
  const minutes = findings.reduce((sum, finding) => sum + minutesFor(finding.severity), 0);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return `${days} d ${hours} h`;
}

export function severityCounts(findings) {
  const high = findings.filter((finding) => finding.severity === "HIGH");
  return {
    Crítica: high.filter((finding) => finding.kind === "EXPOSED_CONFIG").length,
    Alta: high.filter((finding) => finding.kind !== "EXPOSED_CONFIG").length,
    Media: findings.filter((finding) => finding.severity === "MEDIUM").length,
    Baja: findings.filter((finding) => finding.severity === "LOW").length,
  };
}

function minutesFor(severity) {
  if (severity === "HIGH") return 240;
  if (severity === "MEDIUM") return 60;
  return 15;
}

function isTestFile(path) {
  const base = path.split("/").pop() || "";
  return base.includes(".test.") || base.includes(".spec.") || base.startsWith("test_");
}

function hasPartner(path, names) {
  const base = path.split("/").pop() || path;
  const stem = base.replace(/\.(jsx|tsx|js|ts|py|java)$/i, "");
  return [`${stem}.test.js`, `${stem}.test.jsx`, `${stem}.spec.js`, `${stem}Test.java`].some((name) => names.has(name));
}
