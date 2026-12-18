/**
 * Lee el dictamen del coordinador desde el hilo sin inventar conteos.
 */

export function coordinatorText(messages) {
  return [...(messages || [])].reverse().find((item) => (
    item.agent === "COORDINATOR" && /informe ejecutivo|veredicto/i.test(item.content || "")
  ))?.content || "";
}

export function verdictLabel(messages) {
  const text = coordinatorText(messages).toLowerCase();
  if (text.includes("fail")) {
    return { label: "RECHAZADO / FAIL", ok: false };
  }
  if (text.includes("pass")) {
    return { label: "APROBADO / PASS", ok: true };
  }
  return { label: "SIN VEREDICTO", ok: null };
}

const CRITERION_ID = /^C[1-5]$/i;

function isTableSeparator(cells) {
  return cells.every((cell) => /^-+$/.test(cell));
}

export function criteriaRows(messages) {
  const block = coordinatorText(messages).split("### Requisitos")[1]?.split("### Observaciones")[0] || "";
  return block.split("\n").map((row) => row.trim()).filter((row) => row.startsWith("|")).map((row) => {
    const cells = row.split("|").map((cell) => cell.trim()).filter(Boolean);
    if (cells.length < 3 || cells[0] === "ID" || isTableSeparator(cells) || !CRITERION_ID.test(cells[0])) {
      return null;
    }
    const estado = cells[2].toLowerCase();
    return { id: cells[0].toUpperCase(), text: cells[1], ok: estado.includes("cumple") && !estado.includes("incumple") };
  }).filter(Boolean);
}

/** Nota de QA para la tarjeta de diagnósticos; 100 cuando el dictamen no lista pruebas faltantes. */
export function qaDisplayScore(messages, qualityRecord) {
  const text = coordinatorText(messages);
  const faltan = text.match(/### Pruebas[\s\S]*?Faltan:\s*([^\n]+)/i)?.[1]?.trim().toLowerCase() || "";
  const noMissing = !faltan || faltan === "ninguno" || faltan === "—" || faltan === "-";
  if (noMissing && /veredicto:\s*pass/i.test(text)) {
    return 100;
  }
  if (noMissing && scanSaysTestsOk(messages)) {
    return 100;
  }
  if (typeof qualityRecord?.score === "number" && qualityRecord.score > 0) {
    return qualityRecord.score;
  }
  return noMissing ? 100 : (qualityRecord?.score ?? 0);
}

function scanSaysTestsOk(messages) {
  return (messages || []).some((item) => item.agent === "QA" && /pass|aprobado/i.test(item.content || ""));
}

export function criteriaScore(messages) {
  const rows = criteriaRows(messages);
  if (rows.length === 0) {
    return null;
  }
  const passed = rows.filter((row) => row.ok).length;
  return { passed, total: rows.length, percent: Math.round((passed / rows.length) * 100) };
}

export function shortenSessionId(value) {
  const text = String(value || "");
  if (text.length <= 14) {
    return text;
  }
  return `${text.slice(0, 8)}…${text.slice(-4)}`;
}