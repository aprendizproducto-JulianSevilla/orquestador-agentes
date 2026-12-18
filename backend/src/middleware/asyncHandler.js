/**
 * Envuelve una ruta async para que una promesa rechazada llegue al manejador de errores.
 * @param {Function} handler Ruta que puede devolver una promesa.
 * @returns {Function} Middleware de Express.
 */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
