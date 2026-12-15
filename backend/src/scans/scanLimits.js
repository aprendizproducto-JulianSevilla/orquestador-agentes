/**
 * Small scan helpers shared by the scan service.
 * Percent grows while files are read and stops at 95 until the audit is stored.
 * A missing token key and a bad token keep their own error codes.
 * Only an administrator may start a scan.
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
