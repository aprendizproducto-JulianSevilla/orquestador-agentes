/**
 * Construye un PDF Certicámara a partir del Markdown ejecutivo.
 * La barra superior es azul marino #003366 y la regla de acento #0072CE.
 * El texto usa WinAnsi. El nombre de descarga reemplaza la extensión Markdown.
 * Las páginas se limitan a cuarenta. Una tabla larga usa el tamaño menor.
 * Los paréntesis en el texto se escapan para que el flujo de contenido siga válido.
 * La primera franja es 0 0.2 0.4 y la regla inferior 0 0.447 0.808.
 */
const EXTRA = {
  á: 0xe1, é: 0xe9, í: 0xed, ó: 0xf3, ú: 0xfa, ñ: 0xf1, ü: 0xfc,
  Á: 0xc1, É: 0xc9, Í: 0xcd, Ó: 0xd3, Ú: 0xda, Ñ: 0xd1, Ü: 0xdc,
  "¿": 0xbf, "¡": 0xa1,
};

export function construirPdf(markdown) {
  const pages = paginar(trazosDe(markdown));
  const objects = [];
  const kids = pages.map((_, index) => `${5 + index * 2} 0 R`).join(" ");
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(`2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${kids}] >>\nendobj\n`);
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");
  pages.forEach((page, index) => {
    const stream = flujo(page);
    const pageId = 5 + index * 2;
    objects.push(`${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${pageId + 1} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>\nendobj\n`);
    objects.push(`${pageId + 1} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`);
  });
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(pdf.length);
  for (let index = 0; index < pdf.length; index += 1) {
    bytes[index] = pdf.charCodeAt(index) & 0xff;
  }
  return bytes;
}

export function descargarPdf(reporte) {
  const bytes = construirPdf(reporte.markdown);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const file = new Blob([copy], { type: "application/pdf" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = reporte.archivo.replace(/\.md$/, ".pdf");
  link.click();
  URL.revokeObjectURL(link.href);
}

function trazosDe(markdown) {
  const output = [{ texto: "", tam: 28, negrita: false }];
  for (const raw of markdown.split("\n")) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      output.push({ texto: "", tam: 11, negrita: false });
    } else if (line.startsWith("# ")) {
      output.push({ texto: line.slice(2), tam: 16, negrita: true });
    } else if (line.startsWith("## ")) {
      output.push({ texto: line.slice(3), tam: 13, negrita: true });
    } else if (line.startsWith("### ")) {
      output.push({ texto: line.slice(4), tam: 12, negrita: true });
    } else {
      const size = line.trim().startsWith("|") ? 8 : 11;
      for (const piece of wrap(line, size === 8 ? 110 : 92)) {
        output.push({ texto: piece, tam: size, negrita: false });
      }
    }
  }
  return output;
}

function flujo(trazos) {
  let y = 790;
  const parts = [
    "0.000 0.200 0.400 rg",
    "0 800 595 42 re",
    "f",
    "0.000 0.447 0.808 rg",
    "0 796 595 4 re",
    "f",
    "0 0 0 rg",
    "BT",
  ];
  for (const trazo of trazos) {
    const height = trazo.texto === "" ? 8 : trazo.tam + 5;
    parts.push(trazo.negrita ? `/F2 ${trazo.tam} Tf` : `/F1 ${trazo.tam} Tf`);
    parts.push(`1 0 0 1 48 ${y.toFixed(2)} Tm`);
    parts.push(`(${escapePdf(trazo.texto)}) Tj`);
    y -= height;
  }
  parts.push("ET");
  return parts.join("\n");
}

function paginar(trazos) {
  const pages = [];
  let current = [];
  let y = 790;
  for (const trazo of trazos) {
    const height = trazo.texto === "" ? 8 : trazo.tam + 5;
    if (y - height < 48 && current.length > 0) {
      pages.push(current);
      current = [];
      y = 790;
    }
    current.push(trazo);
    y -= height;
  }
  if (current.length > 0) {
    pages.push(current);
  }
  return pages.length > 0 ? pages.slice(0, 40) : [[{ texto: "Informe ejecutivo", tam: 16, negrita: true }]];
}

function wrap(text, max) {
  if (text.length <= max) return [text];
  const lines = [];
  let current = "";
  for (const word of text.split(" ")) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > max && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function escapePdf(text) {
  let output = "";
  for (const char of text) {
    const special = EXTRA[char];
    if (special !== undefined) {
      output += String.fromCharCode(special);
    } else {
      const code = char.codePointAt(0) ?? 63;
      output += code >= 32 && code <= 126 ? char : "?";
    }
  }
  return output.replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}
