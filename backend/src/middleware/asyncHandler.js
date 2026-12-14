/**
 * Wraps an async route so a rejected promise reaches the error handler.
 * @param {Function} handler Route that may return a promise.
 * @returns {Function} Express middleware.
 */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
