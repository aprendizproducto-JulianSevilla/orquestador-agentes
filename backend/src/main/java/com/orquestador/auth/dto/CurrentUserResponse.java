package com.orquestador.auth.dto;

import com.orquestador.users.Role;
import com.orquestador.users.UserPrincipal;
import java.util.UUID;

public record CurrentUserResponse(UUID id, String email, String displayName, Role role) {

    public static CurrentUserResponse from(UserPrincipal principal) {
        return new CurrentUserResponse(
                principal.getId(),
                principal.getEmail(),
                principal.getDisplayName(),
                principal.getRole());
    }
}
