package com.orquestador.auth;

public final class LoginErrors {

    public static final String NOT_INVITED = "not_invited";
    public static final String INACTIVE = "inactive";
    public static final String GITHUB_EMAIL = "github_email";
    public static final String GITHUB_CONFLICT = "github_conflict";
    public static final String GITHUB_PROFILE = "github_profile";
    public static final String OAUTH = "oauth";
    public static final String REJECTED = "rejected";
    public static final String PASSWORD = "password";
    public static final String GITHUB = "github";

    private LoginErrors() {
    }

    public static String publicCode(String code) {
        return switch (code) {
            case NOT_INVITED, INACTIVE, GITHUB_EMAIL, GITHUB_CONFLICT, GITHUB_PROFILE -> code;
            default -> OAUTH;
        };
    }
}
