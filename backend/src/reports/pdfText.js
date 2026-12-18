/**
 * Normaliza la puntuación Unicode para las fuentes integradas del PDF (Helvetica).
 * @param {string|null|undefined} text Línea en bruto.
 * @returns {string} Texto seguro en ASCII.
 */
export function sanitizePdfText(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/\u00A0/g, " ")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u2022/g, "*")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, "\"")
    .replace(/\u00AB/g, "\"")
    .replace(/\u00BB/g, "\"")
    .replace(/\u2026/g, "...")
    .replace(/\u00B7/g, "*")
    .replace(/[\u00AB\u00BB\u2039\u203A]/g, "\"")
    .replace(/[\u00AB\u00BB]/g, "\"");
}