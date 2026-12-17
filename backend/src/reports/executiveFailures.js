/**
 * Merges static audit findings (H) and failed README criteria (C) for the failure summary.
 * @param {{ findings?: object[], criteriaTable?: object[] }} executive Executive audit payload.
 * @returns {object[]} Failure cards in display order.
 */
export function listExecutiveFailures(executive) {
  const findings = executive?.findings ?? [];
  const criteria = (executive?.criteriaTable ?? [])
    .filter((row) => row.status !== "cumple")
    .map((row) => criterionFailure(row));
  return [...findings, ...criteria];
}

function criterionFailure(row) {
  const label = clip(row.criterion);
  return {
    id: row.id,
    kind: "CRITERION",
    path: "README.md",
    title: `Criterio incumplido: ${label}`,
    severity: "MEDIUM",
    whatFailed: `El requisito «${label}» no se cumple según el inventario del escaneo.`,
    location: `README.md · ${row.id}`,
    impact: "El producto no demuestra un requisito documentado en el README.",
    solution: "Implementar o corregir lo exigido, o actualizar el README hasta que el criterio sea comprobable y cumpla.",
  };
}

function clip(text, max = 160) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  if (value.length <= max) {
    return value;
  }
  return `${value.slice(0, max - 1)}…`;
}