/**
 * Renderiza el informe de hallazgos ejecutivos como PDF de Certicámara.
 * La cabecera usa navy #003366 y acento #0072CE.
 * Siguen los metadatos, las tarjetas de fallo, los archivos de QA, la tabla de criterios y las observaciones.
 * El texto no se comprime para que una prueba pueda leer las etiquetas. Los archivos fuente no se incrustan.
 *
 * @param {{ report: object, executive: object, sessionId: string|null, generatedAt: Date }} input Contexto del informe.
 * @returns {Promise<Buffer>} Bytes del PDF.
 */
import PDFDocument from "pdfkit";
import { listExecutiveFailures } from "./executiveFailures.js";
import { sanitizePdfText } from "./pdfText.js";

const NAVY = "#003366";
const ACCENT = "#0072CE";
const INK = "#1E293B";

export function writePdf({ report, executive, sessionId, generatedAt }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48, compress: false });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    paint(doc, report, executive, sessionId, generatedAt || new Date());
    doc.end();
  });
}

function paint(doc, report, executive, sessionId, generatedAt) {
  banner(doc);
  field(doc, "Proyecto", `${report.owner}/${report.name} · rama ${report.branch}`);
  field(doc, "Fecha/hora", generatedAt.toLocaleString("es", { dateStyle: "short", timeStyle: "short" }));
  field(doc, "Sesión", sessionId || "-");
  field(doc, "Veredicto final", executive.verdict);
  field(doc, "Motivo", executive.motivo);
  field(doc, "Métricas", `${executive.metrics.evaluated} evaluadas, ${executive.metrics.passed} cumplen, ${executive.metrics.failed} fallan`);
  heading(doc, "Resumen de fallos detectados");
  failures(doc, listExecutiveFailures(executive));
  heading(doc, "Estado de pruebas automatizadas (QA)");
  qaBlock(doc, executive.qaStatus);
  heading(doc, "Tabla resumen de requisitos evaluados (C1..Cn)");
  criteria(doc, executive.criteriaTable);
  heading(doc, "Observaciones y mejoras opcionales");
  executive.observations.forEach((line) => body(doc, line));
}

function banner(doc) {
  doc.save();
  doc.rect(0, 0, doc.page.width, 72).fill(NAVY);
  doc.rect(0, 72, doc.page.width, 6).fill(ACCENT);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(16);
  doc.text("Informe ejecutivo de hallazgos y soluciones", 48, 24, { width: doc.page.width - 96 });
  doc.font("Helvetica").fontSize(10).text("Certicámara", 48, 48);
  doc.restore();
  doc.y = 96;
  doc.fillColor(INK);
}

function heading(doc, title) {
  doc.moveDown(0.6);
  doc.font("Helvetica-Bold").fontSize(13).fillColor(ACCENT).text(sanitizePdfText(title), { width: width(doc) });
  doc.fillColor(INK);
  doc.moveDown(0.2);
}

function field(doc, label, value) {
  doc.font("Helvetica-Bold").fontSize(11).text(`${sanitizePdfText(label)}: `, { continued: true, width: width(doc) });
  doc.font("Helvetica").text(sanitizePdfText(value) || "-", { width: width(doc) });
}

function failures(doc, findings) {
  if (!findings.length) {
    body(doc, "No se encontraron fallos.");
    return;
  }
  findings.forEach((item) => {
    body(doc, `${item.id} · ${item.title} · ${item.severity}`);
    body(doc, `Qué falló: ${item.whatFailed}`);
    body(doc, `Ubicación: ${item.location}`);
    body(doc, `Impacto: ${item.impact}`);
    body(doc, `Solución: ${item.solution}`);
  });
}

function qaBlock(doc, status) {
  body(doc, `Existentes: ${list(status.existing)}`);
  body(doc, `Faltantes: ${list(status.missing)}`);
}

function criteria(doc, rows) {
  if (!rows.length) {
    body(doc, "No hay criterios en el README.");
    return;
  }
  rows.forEach((row) => body(doc, `${row.id}: ${row.criterion} - ${row.status}`));
}

function body(doc, line) {
  doc.font("Helvetica").fontSize(10).fillColor(INK).text(sanitizePdfText(line), { width: width(doc) });
}

function list(values) {
  return values?.length ? values.join(", ") : "ninguno";
}

function width(doc) {
  return doc.page.width - 96;
}
