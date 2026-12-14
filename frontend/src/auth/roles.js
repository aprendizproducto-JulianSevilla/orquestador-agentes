/**
 * Role helpers used by the pages to show or hide actions.
 * Only an administrator manages projects. A member may also approve changes and chat.
 * @param {string} role Current user role.
 * @returns {boolean} Whether the action is allowed.
 */
const ROLE_LABELS = {
  ADMIN: "Administrador",
  MEMBER: "Miembro",
  READONLY: "Solo lectura",
};

export function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

export function canManageProjects(role) {
  return role === "ADMIN";
}

export function canUseChat(role) {
  return role === "ADMIN" || role === "MEMBER";
}

export function canApproveChanges(role) {
  return role === "ADMIN" || role === "MEMBER";
}
