/**
 * Renderiza un informe de progreso como Markdown y como las líneas usadas por el PDF.
 * El texto incluye las tres áreas, lo hecho, lo pendiente y los riesgos.
 * @param {object} content Informe construido por el servicio de informes.
 * @returns {string} Documento Markdown.
 * statusLabel traduce un estado de escaneo al español.
 */
export function statusLabel(status) {
  if (status === "RUNNING") {
    return "En curso";
  }
  if (status === "COMPLETED") {
    return "Listo";
  }
  if (status === "FAILED") {
    return "Falló";
  }
  return status;
}

export function markdown(content) {
  const text = [];
  text.push(`# Informe de ${content.owner}/${content.name}`);
  text.push("");
  text.push(`Rama: ${content.branch}`);
  text.push("");
  text.push("## Avance general");
  text.push("");
  text.push(`${content.overallPercent} %`);
  text.push("");
  text.push("## Áreas");
  text.push("");
  for (const area of content.areas) {
    text.push(`- ${area.label} (peso ${area.weightPercent} %): ${area.percent} %`);
  }
  appendList(text, "Hecho", content.done);
  appendList(text, "Pendiente", content.pending);
  appendList(text, "Riesgos", content.risks);
  text.push("");
  text.push("## Historial de escaneos");
  text.push("");
  if (content.history.length === 0) {
    text.push("Todavía no hay escaneos.");
    return `${text.join("\n")}\n`;
  }
  text.push("| Inicio | Estado | Avance | Leídos | Omitidos |");
  text.push("| --- | --- | --- | --- | --- |");
  for (const scan of content.history) {
    text.push(`| ${scan.startedAt} | ${statusLabel(scan.status)} | ${scan.percent} % | ${scan.filesRead} | ${scan.filesSkipped} |`);
  }
  return `${text.join("\n")}\n`;
}

export function reportLines(content) {
  const lines = [];
  lines.push(`Informe de ${content.owner}/${content.name}`);
  lines.push(`Rama: ${content.branch}`);
  lines.push(`Avance general: ${content.overallPercent} %`);
  lines.push("Áreas");
  for (const area of content.areas) {
    lines.push(`${area.label} (peso ${area.weightPercent} %): ${area.percent} %`);
  }
  lines.push("Hecho");
  lines.push(...content.done);
  lines.push("Pendiente");
  lines.push(...content.pending);
  lines.push("Riesgos");
  lines.push(...content.risks);
  lines.push("Historial de escaneos");
  if (content.history.length === 0) {
    lines.push("Todavía no hay escaneos.");
    return lines;
  }
  for (const scan of content.history) {
    lines.push(`${scan.startedAt} ${statusLabel(scan.status)} ${scan.percent} % leídos ${scan.filesRead} omitidos ${scan.filesSkipped}`);
  }
  return lines;
}

function appendList(text, title, items) {
  text.push("");
  text.push(`## ${title}`);
  text.push("");
  for (const item of items) {
    text.push(`- ${item}`);
  }
}
