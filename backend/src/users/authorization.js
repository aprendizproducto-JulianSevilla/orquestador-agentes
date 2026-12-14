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
