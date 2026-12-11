package com.orquestador.users;

/**
 * Permissions described for each role. Read-only people can open the app.
 * Changing users, projects, approvals, or the chat requires a stronger role.
 */
public final class AuthorizationPolicy {

    private AuthorizationPolicy() {
    }

    public static boolean canManageAccess(Role role) {
        return role == Role.ADMIN;
    }

    public static boolean canManageProjects(Role role) {
        return role == Role.ADMIN;
    }

    public static boolean canApproveChanges(Role role) {
        return role == Role.ADMIN || role == Role.MEMBER;
    }

    public static boolean canUseChat(Role role) {
        return role == Role.ADMIN || role == Role.MEMBER;
    }

    public static boolean canView(Role role) {
        return role != null;
    }
}
