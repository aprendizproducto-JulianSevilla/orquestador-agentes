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
  constructor(code) {
    super(code);
    this.name = "CloneFailedError";
    this.code = code;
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
