/**
 * Utilidades de rol que las páginas usan para mostrar u ocultar acciones.
 * Solo un administrador gestiona proyectos. Un miembro también puede aprobar cambios y usar el chat.
 * @param {string} role Rol del usuario actual.
 * @returns {boolean} Si la acción está permitida.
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
