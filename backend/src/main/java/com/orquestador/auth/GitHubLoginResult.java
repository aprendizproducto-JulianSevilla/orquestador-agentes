package com.orquestador.auth;

import com.orquestador.users.UserPrincipal;

public sealed interface GitHubLoginResult {

    record Authenticated(UserPrincipal principal, boolean linkedAccount) implements GitHubLoginResult {
    }

    record Rejected(String code) implements GitHubLoginResult {
    }
}
