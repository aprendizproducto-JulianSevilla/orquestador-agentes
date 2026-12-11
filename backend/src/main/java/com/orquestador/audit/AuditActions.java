package com.orquestador.audit;

public final class AuditActions {

    public static final String LOGIN_SUCCESS = "LOGIN_SUCCESS";
    public static final String LOGIN_FAILURE = "LOGIN_FAILURE";
    public static final String LOGIN_DENIED = "LOGIN_DENIED";
    public static final String LOGOUT = "LOGOUT";
    public static final String GITHUB_LINKED = "GITHUB_LINKED";
    public static final String ADMIN_SEEDED = "ADMIN_SEEDED";

    private AuditActions() {
    }
}
