/**
 * Formatea un instante como tiempo relativo breve en español.
 * El texto es "hace un momento", "hace N min", "hace N h" o "hace N d".
 *
 * @param {string} iso Marca de tiempo ISO de la API.
 * @param {number} [now] Tiempo actual en milisegundos.
 * @returns {string} Tiempo relativo en español.
 */
export function relativeTime(iso, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (minutes < 1) {
    return "hace un momento";
  }
  if (minutes < 60) {
    return `hace ${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `hace ${hours} h`;
  }
  return `hace ${Math.floor(hours / 24)} d`;
}
