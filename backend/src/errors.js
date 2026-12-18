/**
 * Errores HTTP como problem+json y los errores de dominio que lanzan los servicios.
 * Cada helper fija el status, el título en español y un code estable.
 * problem escribe la respuesta y omite campos vacíos.
 * HttpError lleva status, title, detail, code y extras opcionales.
 * validationError adjunta un mensaje por campo.
 * Fallos de clone, token y rama conservan sus propios codes para que la UI los explique.
 * @param {number} status Status HTTP.
 * @param {string} title Título breve en español.
 * @param {string} detail Explicación en español.
 * @param {string} code Code estable para máquinas.
 * @returns {HttpError} Error que la capa de rutas convierte en documento problem.
 * omitNulls elimina campos null de los payloads de scan.
 */
export class HttpError extends Error {
  constructor(status, title, detail, code, extras) {
    super(detail);
    this.name = "HttpError";
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.code = code;
    this.extras = extras;
  }
}

export class TokenKeyMissingError extends Error {
  constructor() {
    super("token_key_missing");
    this.name = "TokenKeyMissingError";
    this.code = "token_key_missing";
  }
}

export class TokenUnreadableError extends Error {
  constructor() {
    super("token_unreadable");
    this.name = "TokenUnreadableError";
    this.code = "token_unreadable";
  }
}

export class CloneFailedError extends Error {
  constructor(code, detail = null) {
    super(detail || code);
    this.name = "CloneFailedError";
    this.code = code;
    this.detail = detail;
  }
}

export function validationError(errors) {
  return new HttpError(
    400,
    "La solicitud no es válida",
    "Revisa los campos e inténtalo de nuevo.",
    "validation_error",
    { errors },
  );
}

export function projectNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos ese proyecto.", "project_not_found");
}

export function scanNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos ese escaneo.", "scan_not_found");
}

export function qualityNotFound() {
  return new HttpError(404, "Sin auditoría", "Todavía no hay una auditoría de calidad.", "quality_not_found");
}

export function qualityAuditRequired() {
  return new HttpError(409, "Auditoría pendiente", "Genera propuestas cuando exista una auditoría de calidad.", "quality_audit_required");
}

export function proposalNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos esa propuesta.", "proposal_not_found");
}

export function invalidProposalTransition() {
  return new HttpError(409, "Estado no válido", "Esa propuesta no admite este cambio.", "invalid_transition");
}

export function unsafeBranch() {
  return new HttpError(409, "Rama no permitida", "El agente no escribe en la rama principal ni en la rama base.", "unsafe_branch");
}

export function invalidProposalPath() {
  return new HttpError(400, "Ruta no válida", "La propuesta apunta a una ruta que no se puede usar.", "invalid_path");
}

export function branchPublishFailed(code) {
  return new HttpError(502, "No se pudo publicar la rama", "No se pudo crear la rama de trabajo en GitHub.", code || "clone_failed");
}

export function tokenUnreadable() {
  return new HttpError(409, "Token ilegible", "No se pudo leer el token guardado.", "token_unreadable");
}

export function scanInProgress() {
  return new HttpError(409, "Escaneo en curso", "Ya hay un escaneo en curso para este proyecto.", "scan_in_progress");
}

export function chatNotReady() {
  return new HttpError(409, "Escaneo pendiente", "El chat se habilita cuando el escaneo esté listo.", "chat_not_ready");
}

export function invalidRepository(detail) {
  return new HttpError(400, "Repositorio no válido", detail, "invalid_repository");
}

export function forbidden() {
  return new HttpError(403, "No autorizado", "No tienes permiso para esta acción.", "forbidden");
}

export function unauthenticated() {
  return new HttpError(401, "Autenticación requerida", "Inicia sesión para continuar.", "unauthenticated");
}

export function authenticationFailed() {
  return new HttpError(
    401,
    "No se pudo iniciar sesión",
    "Correo o contraseña incorrectos, o la cuenta no está activa.",
    "authentication_failed",
  );
}

export function csrfRejected() {
  return new HttpError(
    403,
    "Solicitud rechazada",
    "La solicitud no incluye la verificación de seguridad. Recarga la página e inténtalo de nuevo.",
    "csrf",
  );
}

export function tokenKeyMissing() {
  return new HttpError(
    503,
    "Configuración incompleta",
    "El servidor no está listo para guardar tokens.",
    "token_key_missing",
  );
}

export function instancePath(req) {
  const raw = req.originalUrl || req.url || "/";
  const query = raw.indexOf("?");
  return query === -1 ? raw : raw.slice(0, query);
}

export function sendProblem(res, req, error) {
  const status = error.status ?? 500;
  const body = {
    type: "about:blank",
    title: error.title ?? "Error interno",
    status,
    detail: error.detail ?? "Ocurrió un error interno.",
    instance: instancePath(req),
    code: error.code ?? "internal_error",
  };
  if (error.extras) {
    Object.assign(body, error.extras);
  }
  res.status(status);
  res.set("Content-Type", "application/problem+json; charset=utf-8");
  res.send(JSON.stringify(body));
}

export function omitNulls(value) {
  if (Array.isArray(value)) {
    return value.map(omitNulls);
  }
  if (value && typeof value === "object") {
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== null && item !== undefined) {
        result[key] = omitNulls(item);
      }
    }
    return result;
  }
  return value;
}

export function sendJson(res, status, body) {
  res.status(status).json(omitNulls(body));
}

export function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof SyntaxError && error.status === 400) {
    sendProblem(res, req, new HttpError(
      400,
      "La solicitud no es válida",
      "El cuerpo de la solicitud no es JSON válido.",
      "invalid_json",
    ));
    return;
  }
  if (error instanceof HttpError) {
    sendProblem(res, req, error);
    return;
  }
  if (error instanceof TokenKeyMissingError) {
    sendProblem(res, req, tokenKeyMissing());
    return;
  }
  console.error(`Unhandled error on ${instancePath(req)} (${error?.name || "Error"})`);
  sendProblem(res, req, new HttpError(500, "Error interno", "Ocurrió un error interno.", "internal_error"));
}
