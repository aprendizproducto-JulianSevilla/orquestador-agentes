/**
 * Formats scan paths, README criteria, and finding lines for the agent report.
 * Counts use the stored paths. A criterion meets the scan when every named file is present.
 * Coverage counts source files that have a partner test. The letter follows the score bands.
 * Citations keep at most three paths that the scan actually read.
 */
const SOURCE = /\.(js|jsx|py|java)$/i;
const EXTENSIONS = {
  js: "JavaScript", jsx: "JavaScript", ts: "TypeScript", tsx: "TypeScript",
  py: "Python", java: "Java", css: "CSS", md: "Markdown",
};

/**
 * @param {{ path?: string, text?: string }|null} readme README captured for this scan.
 * @returns {object[]} Up to 12 headings or list items with their line numbers.
 */
export function criteriaFrom(readme) {
  if (!readme?.text) {
    return [];
  }
  const criteria = [];
  const rows = String(readme.text).replaceAll("\r\n", "\n").replaceAll("\r", "\n").split("\n");
  rows.forEach((row, index) => {
    const trimmed = row.trim();
    const marker = /^(#{1,6}\s+|[-*]\s+|\d+[.)]\s+)/.test(trimmed);
    const text = trimmed.replace(/^#{1,6}\s+/, "").replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, "");
    if (!marker || text.length < 3 || criteria.length >= 12) {
      return;
    }
    criteria.push({ path: readme.path || "README.md", line: index + 1, text, file: readme.path || "README.md" });
  });
  return criteria;
}

/**
 * @param {string} text Criterion text.
 * @param {string[]} paths Scanned relative paths.
 * @returns {boolean} True when every file named in the text was scanned.
 */
export function meets(text, paths) {
  const named = text.match(/[\w./-]+\.(?:js|jsx|py|java|md|yml|yaml|json)/gi) || [];
  if (named.length === 0) {
    return true;
  }
  return named.every((file) => paths.includes(file) || paths.some((item) => item.endsWith(`/${file}`)));
}

export function languages(paths) {
  return summarize(paths, (filePath) => EXTENSIONS[filePath.split(".").pop().toLowerCase()] || "Otros", "sin archivos para clasificar");
}

export function folders(paths) {
  return summarize(paths, (filePath) => {
    const parts = filePath.split(/[/\\]/);
    return parts.length > 1 ? parts[0] : "(raíz)";
  }, "sin carpetas indexadas");
}

export function folderTable(paths) {
  const counts = countsOf(paths, (filePath) => {
    const parts = filePath.split(/[/\\]/);
    return parts.length > 1 ? parts[0] : "(raíz)";
  });
  const rows = ["| Ruta | Interfaz |", "| --- | --- |"];
  if (counts.size === 0) {
    rows.push("| — | sin rutas escaneadas |");
  }
  for (const [name, count] of counts) {
    rows.push(`| ${name} | ${count} archivo(s) |`);
  }
  return rows.join("\n");
}

export function coverageText(paths) {
  const names = new Set(paths.map((filePath) => filename(filePath)));
  const sources = paths.filter((filePath) => SOURCE.test(filePath) && !isTest(filename(filePath)));
  if (sources.length === 0) {
    return "Cobertura: no hay archivos fuente .js, .jsx, .py o .java.";
  }
  const passing = sources.filter((filePath) => hasPartner(filename(filePath), names)).length;
  return `Cobertura: ${passing} de ${sources.length} archivos fuente tienen prueba.`;
}

export function letter(score) {
  if (score >= 90) return "A";
  if (score >= 75) return "B";
  if (score >= 60) return "C";
  if (score >= 40) return "D";
  return "E";
}

export function lineOf(item) {
  const match = /Línea (\d+)/.exec(item.detail || "");
  return match ? Number(match[1]) : 1;
}

export function cite(allowed, candidates, findings) {
  const known = new Set(allowed);
  const lines = new Map((findings || []).map((item) => [item.path, lineOf(item)]));
  const chosen = [];
  for (const filePath of candidates) {
    if (known.has(filePath) && !chosen.includes(filePath)) {
      chosen.push(filePath);
    }
    if (chosen.length === 3) {
      break;
    }
  }
  return chosen.map((filePath) => ({ path: filePath, line: lines.get(filePath) || 1 }));
}

function summarize(paths, key, empty) {
  if (paths.length === 0) {
    return empty;
  }
  return [...countsOf(paths, key).entries()].sort((left, right) => right[1] - left[1]).slice(0, 4)
    .map(([name, count]) => `${name} (${count})`).join(", ");
}

function countsOf(paths, key) {
  const counts = new Map();
  for (const filePath of paths) {
    const name = key(filePath);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return counts;
}

function hasPartner(name, names) {
  const lower = name.toLowerCase();
  const stem = name.replace(/\.(jsx|js|py|java)$/i, "");
  if (lower.endsWith(".java")) {
    return names.has(`${stem}Test.java`);
  }
  if (lower.endsWith(".py")) {
    return names.has(`test_${stem}.py`) || names.has(`${stem}_test.py`);
  }
  return [`${stem}.test.js`, `${stem}.spec.js`, `${stem}.test.jsx`, `${stem}.spec.jsx`].some((item) => names.has(item));
}

function isTest(name) {
  const lower = name.toLowerCase();
  return lower.includes(".test.") || lower.includes(".spec.") || lower.startsWith("test_") || /Test\.java$/i.test(name);
}

function filename(filePath) {
  const parts = String(filePath).split(/[/\\]/);
  return parts[parts.length - 1] || filePath;
}
