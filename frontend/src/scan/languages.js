/**
 * Agrupa rutas indexadas por idioma según la extensión del archivo.
 * Extensiones desconocidas cuentan como Otros. Los porcentajes se redondean y ajustan para sumar 100.
 *
 * @param {string[]} paths Rutas del repositorio de un scan.
 * @returns {Array<{ name: string, percent: number }>} Participación por idioma.
 */
const NAMES = {
  js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript", cjs: "JavaScript",
  ts: "TypeScript", tsx: "TypeScript",
  py: "Python", java: "Java", css: "CSS", html: "HTML",
  json: "JSON", md: "Markdown", yml: "YAML", yaml: "YAML",
};

export function languageShares(paths) {
  const counts = new Map();
  for (const path of paths || []) {
    const name = languageName(path);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  const total = [...counts.values()].reduce((sum, count) => sum + count, 0);
  if (total === 0) {
    return [];
  }
  const rows = [...counts.entries()].map(([name, count]) => ({
    name,
    percent: Math.floor((count * 100) / total),
    remainder: (count * 100) % total,
  }));
  let leftover = 100 - rows.reduce((sum, row) => sum + row.percent, 0);
  rows.sort((a, b) => b.remainder - a.remainder);
  for (const row of rows) {
    if (leftover <= 0) {
      break;
    }
    row.percent += 1;
    leftover -= 1;
  }
  return rows
    .map(({ name, percent }) => ({ name, percent }))
    .sort((a, b) => b.percent - a.percent);
}

function languageName(path) {
  const base = path.split("/").pop() || path;
  const dot = base.lastIndexOf(".");
  if (dot < 0) {
    return "Otros";
  }
  return NAMES[base.slice(dot + 1).toLowerCase()] || "Otros";
}
