/**
 * Ayudantes pequeños de scan compartidos por el scan service.
 * El porcentaje crece mientras se leen archivos y se detiene en 95 hasta guardar el audit.
 * Una clave de token ausente y un token inválido conservan sus propios error codes.
 * Solo un administrador puede iniciar un scan.
 */
import { CloneFailedError, TokenKeyMissingError, TokenUnreadableError, forbidden } from "../errors.js";
import { canManageProjects } from "../users/authorization.js";

export function percentFor(filesRead, total, stage) {
  if (stage === "counting") {
    return 12;
  }
  if (total <= 0) {
    return 90;
  }
  return Math.min(95, 15 + Math.floor((75 * filesRead) / total));
}

export function requireManager(user) {
  if (!user || !canManageProjects(user.role)) {
    throw forbidden();
  }
}

export function failureCode(error) {
  if (error instanceof CloneFailedError) {
    return error.code;
  }
  if (error instanceof TokenUnreadableError) {
    return "token_unreadable";
  }
  if (error instanceof TokenKeyMissingError) {
    return "token_key_missing";
  }
  console.warn(`Scan failed (${error?.name || "Error"})`);
  return "scan_failed";
}

export function openToken(cipher, project) {
  if (!project.tokenCiphertext) {
    return null;
  }
  return cipher.open(project._id, project.tokenIv, project.tokenCiphertext);
}
