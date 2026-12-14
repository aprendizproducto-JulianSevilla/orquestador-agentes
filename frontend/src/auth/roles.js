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
