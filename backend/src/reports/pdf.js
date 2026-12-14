/**
 * Renders the same report lines as a one-page-or-more PDF.
 * @param {object} content Report built by the report service.
 * @returns {Promise<Buffer>} PDF bytes.
 */
import PDFDocument from "pdfkit";
import { reportLines } from "./markdown.js";

export function writePdf(content) {
  const lines = reportLines(content);
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    lines.forEach((line, index) => {
      doc.font("Helvetica").fontSize(index === 0 ? 16 : 11).text(line || " ", {
        width: doc.page.width - 96,
      });
      doc.moveDown(0.15);
    });
    doc.end();
  });
}
