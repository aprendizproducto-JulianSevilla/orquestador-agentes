/**
 * Convierte el dictamen del coordinador en el informe ejecutivo en Markdown.
 * Las secciones coinciden con la referencia: metadatos, fallos, QA, requisitos y observaciones.
 * Un veredicto ausente queda como SIN VEREDICTO. Los conteos salen del texto del dictamen.
 * Las tarjetas de fallo usan las preguntas de referencia. Los requisitos usan Cumple o Incumple.
 * Lockfiles, pruebas, documentación y módulos fuente no se repiten de un dictamen antiguo.
 * Los títulos decorativos del README quedan fuera de la tabla de requisitos.
 * Un servicio sin prueba se mantiene. Una ruta cubierta por el dominio no.
 * La frase de motivo sigue el conteo de fallos filtrado.
 *
 * @param {{ messages?: object[], sessionId?: string|null, projectName?: string, now?: Date }} input Hilo de chat.
 * @returns {{ archivo: string, markdown: string }} Nombre de descarga y Markdown.
 */
/** Arma el informe cuando el coordinador ya cerró veredicto; si no, devuelve plantilla SIN VEREDICTO. */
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
  const crudos = fallosDe(dictamen);
  const requisitos = requisitosDe(dictamen).filter((row) => !esTitulo(row.descripcion));
  const fallos = uniqFallos([
    ...crudos.filter(hallazgoVigente),
    ...requisitos.filter((row) => !row.cumple).map(falloDeCriterio),
  ]);
  const metricas = metricasDe(dictamen, requisitos, crudos.length - fallos.length);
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
      `- **Motivo:** ${motivoDe(metricas)}`,
      `- **Métricas:** ${metricas.total} criterios evaluados, ${metricas.cumplen} cumplen, ${metricas.fallan} fallan.`,
      "",
      "## Resumen de fallos detectados",
      "",
      fallosTexto,
      "",
      "## Estado de pruebas automatizadas (QA)",
      "",
      `- **Qué existe:** ${pruebas.existen}`,
      `- **Qué falta:** ${faltanDe(dictamen)}`,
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

function metricasDe(texto, requisitos, omitidos = 0) {
  const numeros = (linea(texto, "Criterios").match(/\d+/g) || []).map(Number);
  if (numeros.length >= 3) {
    return { total: Math.max(0, numeros[0] - omitidos), cumplen: numeros[1], fallan: Math.max(0, numeros[2] - omitidos) };
  }
  const fallan = requisitos.filter((row) => !row.cumple).length;
  return { total: requisitos.length, cumplen: requisitos.length - fallan, fallan };
}

/** Convierte una fila Incumple de la tabla en tarjeta de fallo para el resumen. */
function falloDeCriterio(row) {
  return {
    id: row.id,
    titulo: `Criterio incumplido: ${row.descripcion}`,
    severidad: "Media",
    que: "El requisito del README no se verifica con el inventario del escaneo.",
    donde: `README.md · ${row.id}`,
    impacto: "El producto no demuestra un requisito documentado.",
    solucion: "Implementar o corregir lo exigido, o actualizar el README hasta que el criterio cumpla.",
  };
}

function uniqFallos(items) {
  const seen = new Set();
  const kept = [];
  for (const item of items) {
    const key = item.id || item.titulo;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    kept.push(item);
  }
  return kept;
}

function fallosDe(texto) {
  const seccion = bloque(texto, "Fallos", "Pruebas");
  return seccion.split(/^####\s+/m).slice(1).map((parte, index) => {
    const [cabeza, ...resto] = parte.split("\n");
    const cuerpo = resto.join("\n");
    const idFromHead = cabeza?.match(/^(C\d+|H\d+)\./i)?.[1]?.toUpperCase();
    return {
      id: idFromHead || `H${index + 1}`,
      titulo: cabeza?.split("|")[0]?.replace(/^(?:C|H)\d+\.\s*/, "").trim() || `Fallo ${index + 1}`,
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

function motivoDe(metricas) {
  return metricas.fallan > 0 ? `${metricas.fallan} comprobación(es) no cumplen` : "Todos los criterios y reglas de calidad evaluados cumplen.";
}

function faltanDe(texto) {
  const crudo = pruebasDe(texto).faltan;
  if (!crudo || /ninguno|no indicó|no describió/i.test(crudo)) return crudo;
  const kept = crudo.split(",").map((item) => item.trim()).filter(faltaPrueba);
  return kept.length ? kept.join(", ") : "ninguno";
}

function faltaPrueba(filePath) {
  const name = filePath.split("/").pop() || filePath;
  const wrapper = name === "routes.js" || /Model\.js$/i.test(name) || /\/api\/[^/]+\.jsx?$/i.test(filePath);
  return !wrapper && !esArtefacto(filePath, name) && !esPrueba(name) && !esDoc(filePath) && esCritico(name);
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

function hallazgoVigente(fallo) {
  const ruta = String(fallo.donde || "").replace(/`/g, "").replace(/:\d+$/, "");
  const nombre = ruta.split("/").pop() || ruta;
  const titulo = fallo.titulo || "";
  if (esArtefacto(ruta, nombre)) {
    return false;
  }
  if (/pocos comentarios|marcador pendiente/i.test(titulo) && (esPrueba(nombre) || esDoc(ruta))) {
    return false;
  }
  if (/configuraci[oó]n expuesta/i.test(titulo) && /\.(jsx?|tsx?|mjs|cjs)$/i.test(nombre)) {
    return false;
  }
  if (/falta la prueba/i.test(titulo) && !esCritico(nombre)) {
    return false;
  }
  return true;
}

function esArtefacto(ruta, nombre) {
  const lower = nombre.toLowerCase();
  if (["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "vite-env.d.ts", "main.jsx", "main.tsx"].includes(lower)) {
    return true;
  }
  return /\.config\.(js|ts)$/i.test(lower) || /(^|\/)(test|__tests__)\//i.test(ruta);
}

function esPrueba(nombre) {
  return /\.(test|spec)\./i.test(nombre);
}

function esDoc(ruta) {
  const lower = ruta.toLowerCase();
  return lower.endsWith("readme.md") || lower.includes("/docs/") || lower.startsWith("docs/") || lower.includes(".cursor/rules/");
}

function esCritico(nombre) {
  return /Service\.js$/i.test(nombre) || /Page\.jsx$/i.test(nombre) || ["analyzer.js", "scanner.js", "criteriaAuditor.js", "duplicatesAnalyzer.js"].includes(nombre);
}

function esTitulo(texto) {
  const value = String(texto || "").trim();
  return value.endsWith(":") || /^(orquestador de agentes|requisitos|arranque|configuraci[oó]n)$/i.test(value);
}

function slug(nombre) {
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return limpio.slice(0, 48) || "repositorio";
}
