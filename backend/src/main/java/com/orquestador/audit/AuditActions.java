package com.orquestador.audit;

public final class AuditActions {

    public static final String LOGIN_SUCCESS = "LOGIN_SUCCESS";
    public static final String LOGIN_FAILURE = "LOGIN_FAILURE";
    public static final String LOGIN_DENIED = "LOGIN_DENIED";
    public static final String LOGOUT = "LOGOUT";
    public static final String GITHUB_LINKED = "GITHUB_LINKED";
    public static final String ADMIN_SEEDED = "ADMIN_SEEDED";
    public static final String PROJECT_CREATED = "PROJECT_CREATED";
    public static final String PROJECT_DELETED = "PROJECT_DELETED";
    public static final String SCAN_STARTED = "SCAN_STARTED";
    public static final String SCAN_COMPLETED = "SCAN_COMPLETED";
    public static final String SCAN_FAILED = "SCAN_FAILED";
    public static final String CHAT_MESSAGE = "CHAT_MESSAGE";
    public static final String REPORT_EXPORTED = "REPORT_EXPORTED";

    private AuditActions() {
    }
}
