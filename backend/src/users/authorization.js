/**
 * Role checks shared by the services. Administrator manages projects.
 * A member or an administrator may chat and decide proposals. A reader may not.
 * @param {string} role ADMIN, MEMBER, or READONLY.
 * @returns {boolean} Whether the role is allowed.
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
