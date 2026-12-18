/**
 * Combina hallazgos estáticos de auditoría (H) y criterios del README incumplidos (C) para el resumen de fallos.
 * @param {{ findings?: object[], criteriaTable?: object[] }} executive Carga de auditoría ejecutiva.
 * @returns {object[]} Tarjetas de fallo en orden de visualización.
 */
export function listExecutiveFailures(executive) {
  const findings = executive?.findings ?? [];
  const criteria = (executive?.criteriaTable ?? [])
    .filter((row) => row.status !== "cumple")
    .map((row) => criterionFailure(row));
  return [...findings, ...criteria];
}

/**
 * Métricas de cabecera: las comprobaciones evaluadas son criterios del README más hallazgos de calidad.
 * El recuento de fallos sigue las tarjetas de fallo únicas (H más C incumplidos), sin sumar ambas fórmulas.
 * @param {{ findings?: object[], criteriaTable?: object[] }} executive Carga de auditoría ejecutiva.
 * @returns {{ evaluated: number, passed: number, failed: number }}
 */
export function executiveMetrics(executive) {
  const criteria = executive?.criteriaTable ?? [];
  const findings = executive?.findings ?? [];
  return {
    evaluated: criteria.length + findings.length,
    passed: criteria.filter((row) => row.status === "cumple").length,
    failed: listExecutiveFailures(executive).length,
  };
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