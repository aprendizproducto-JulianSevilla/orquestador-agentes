/**
 * Turns the coordinator dictamen into the executive Markdown report.
 * The sections match the reference: metadata, failures, QA, requirements, and observations.
 * A missing verdict stays SIN VEREDICTO. Counts come from the dictamen text.
 * Failure cards use the reference questions. Requirements use Cumple or Incumple.
 *
 * @param {{ messages?: object[], sessionId?: string|null, projectName?: string, now?: Date }} input Chat thread.
 * @returns {{ archivo: string, markdown: string }} Download name and Markdown.
 */
export function construirReporte({ messages = [], sessionId = null, projectName = "", now = new Date() } = {}) {
  const dictamen = dictamenDe(messages);
  const fecha = now.toLocaleString("es-CO", { hour12: false });
  const dia = now.toISOString().slice(0, 10);
  if (!/veredicto|informe ejecutivo/i.test(dictamen)) {
    return {
      archivo: `reporte-calidad-repositorio-${dia}.md`,
      markdown: [
        "# Informe ejecutivo de hallazgos y soluciones",
        "",
        `- **Fecha y hora:** ${fecha}`,
        `- **Sesión:** ${sessionId || "sin sesión"}`,
        "- **Veredicto final:** SIN VEREDICTO",
        "",
        "El coordinador todavía no cerró el informe ejecutivo de esta sesión.",
        "",
      ].join("\n"),
    };
  }
  const proyecto = projectName || proyectoDe(messages, dictamen);
  const veredicto = veredictoDe(dictamen);
  const fallos = fallosDe(dictamen);
  const requisitos = requisitosDe(dictamen);
  const metricas = metricasDe(dictamen, requisitos);
  const pruebas = pruebasDe(dictamen);
  const observaciones = listaDe(dictamen);
  const fallosTexto = fallos.length === 0
    ? "No se encontraron fallos."
    : fallos.map((fallo) => [
      `### ${fallo.id}. ${fallo.titulo}`,
      "",
      `- **Severidad:** ${fallo.severidad}`,
      `- **¿Qué está fallando?** ${fallo.que}`,
      `- **Archivo y función:** ${fallo.donde}`,
      `- **Impacto en el usuario o negocio:** ${fallo.impacto}`,
      `- **¿Cómo solucionarlo?** ${fallo.solucion}`,
    ].join("\n")).join("\n\n");
  const tabla = requisitos.length === 0
    ? "El dictamen no trajo una tabla de requisitos."
    : ["| ID | Criterio | Estado |", "| --- | --- | --- |", ...requisitos.map((row) => `| ${row.id} | ${row.descripcion} | ${row.cumple ? "Cumple" : "Incumple"} |`)].join("\n");
  const extra = observaciones.length === 0 ? "- Sin observaciones adicionales." : observaciones.map((item) => `- ${item}`).join("\n");
  return {
    archivo: `reporte-calidad-${slug(proyecto)}-${dia}.md`,
    markdown: [
      "# Informe ejecutivo de hallazgos y soluciones",
      "",
      `- **Proyecto:** ${proyecto}`,
      `- **Fecha y hora:** ${fecha}`,
      `- **Sesión:** ${sessionId || "sin sesión"}`,
      `- **Veredicto final:** ${veredicto}`,
      `- **Motivo:** ${linea(dictamen, "Motivo") || "El dictamen no incluyó un motivo."}`,
      `- **Métricas:** ${metricas.total} criterios evaluados, ${metricas.cumplen} cumplen, ${metricas.fallan} fallan.`,
      "",
      "## Resumen de fallos detectados",
      "",
      fallosTexto,
      "",
      "## Estado de pruebas automatizadas (QA)",
      "",
      `- **Qué existe:** ${pruebas.existen}`,
      `- **Qué falta:** ${pruebas.faltan}`,
      "",
      "## Tabla resumen de requisitos evaluados",
      "",
      tabla,
      "",
      "## Observaciones y mejoras opcionales",
      "",
      extra,
      "",
    ].join("\n"),
  };
}

function dictamenDe(messages) {
  const chosen = [...messages].reverse().find((item) => item.agent === "COORDINATOR" && /informe ejecutivo|veredicto/i.test(item.content || ""));
  return chosen?.content || "";
}

function proyectoDe(messages, dictamen) {
  const asked = messages.filter((item) => item.role === "USER").map((item) => item.content || "").join("\n");
  const github = asked.match(/github\.com\/[\w.-]+\/([\w.-]+)/i);
  if (github?.[1]) {
    return github[1];
  }
  const declared = dictamen.match(/^Proyecto:\s*(.+)$/im);
  return declared?.[1]?.trim() || "repositorio";
}

function veredictoDe(texto) {
  const crudo = linea(texto, "Veredicto").toLowerCase();
  if (crudo.includes("fail")) return "REPROBADO/FAIL";
  if (crudo.includes("pass")) return "APROBADO/PASS";
  return "SIN VEREDICTO";
}

function metricasDe(texto, requisitos) {
  const numeros = (linea(texto, "Criterios").match(/\d+/g) || []).map(Number);
  if (numeros.length >= 3) {
    return { total: numeros[0], cumplen: numeros[1], fallan: numeros[2] };
  }
  const fallan = requisitos.filter((row) => !row.cumple).length;
  return { total: requisitos.length, cumplen: requisitos.length - fallan, fallan };
}

function fallosDe(texto) {
  const seccion = bloque(texto, "Fallos", "Pruebas");
  return seccion.split(/^####\s+/m).slice(1).map((parte, index) => {
    const [cabeza, ...resto] = parte.split("\n");
    const cuerpo = resto.join("\n");
    return {
      id: `H${index + 1}`,
      titulo: cabeza?.split("|")[0]?.replace(/^H\d+\.\s*/, "").trim() || `Fallo ${index + 1}`,
      severidad: /alta/i.test(cabeza || "") ? "Alta" : /baja/i.test(cabeza || "") ? "Baja" : "Media",
      que: campo(cuerpo, "Qué"),
      donde: campo(cuerpo, "Dónde"),
      impacto: campo(cuerpo, "Impacto"),
      solucion: campo(cuerpo, "Solución"),
    };
  });
}

function requisitosDe(texto) {
  return bloque(texto, "Requisitos", "Observaciones").split("\n").map((row) => row.trim()).filter((row) => {
    if (!row.startsWith("|")) return false;
    const cells = row.split("|").map((cell) => cell.trim()).filter(Boolean);
    return cells.length >= 2 && cells[0] !== "ID" && !/^[-:| ]+$/.test(cells[0]);
  }).map((row) => {
    const cells = row.split("|").map((cell) => cell.trim()).filter(Boolean);
    const estado = (cells[2] || "").toLowerCase();
    return { id: cells[0], descripcion: cells[1], cumple: estado.includes("cumple") && !estado.includes("incumple") };
  });
}

function pruebasDe(texto) {
  const seccion = bloque(texto, "Pruebas", "Requisitos");
  return {
    existen: linea(seccion, "Existen") || "El dictamen no describió las pruebas existentes.",
    faltan: linea(seccion, "Faltan") || "El dictamen no indicó casos faltantes.",
  };
}

function listaDe(texto) {
  return bloque(texto, "Observaciones", "$").split("\n")
    .map((row) => row.replace(/^[-*]\s*/, "").trim())
    .filter((row) => row && !row.startsWith("#"));
}

function bloque(texto, inicio, fin) {
  const desde = texto.search(new RegExp(`^###\\s+${inicio}`, "im"));
  if (desde < 0) return "";
  const resto = texto.slice(desde);
  const corte = resto.slice(4).search(new RegExp(`^###\\s+${fin}`, "im"));
  return corte < 0 ? resto : resto.slice(0, corte + 4);
}

function linea(texto, etiqueta) {
  return texto.match(new RegExp(`^${etiqueta}:\\s*(.+)$`, "im"))?.[1]?.trim() || "";
}

function campo(cuerpo, nombre) {
  const found = cuerpo.match(new RegExp(`^${nombre}:\\s*([\\s\\S]*?)(?=\\n(?:Qué|Dónde|Impacto|Solución):|$)`, "im"));
  return found?.[1]?.replace(/\s+/g, " ").trim() || "No indicado en el dictamen.";
}

function slug(nombre) {
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return limpio.slice(0, 48) || "repositorio";
}
