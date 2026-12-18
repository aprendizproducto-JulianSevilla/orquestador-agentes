/**
 * Comprobaciones de rol compartidas por los services. El administrador gestiona proyectos.
 * Un member o un administrador puede chatear y decidir propuestas. Un reader no.
 * @param {string} role ADMIN, MEMBER o READONLY.
 * @returns {boolean} Si el rol está permitido.
 */
export function canManageProjects(role) {
  return role === "ADMIN";
}

export function canApproveChanges(role) {
  return role === "ADMIN" || role === "MEMBER";
}

export function canUseChat(role) {
  return role === "ADMIN" || role === "MEMBER";
}

export function normalizeEmail(email) {
  if (email == null) {
    return "";
  }
  return String(email).trim().toLowerCase();
}
