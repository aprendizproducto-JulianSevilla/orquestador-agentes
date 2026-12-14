/**
 * Formats an instant as a short Spanish relative time.
 * The text is "hace un momento", "hace N min", "hace N h", or "hace N d".
 *
 * @param {string} iso ISO timestamp from the API.
 * @param {number} [now] Current time in milliseconds.
 * @returns {string} Relative time in Spanish.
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
