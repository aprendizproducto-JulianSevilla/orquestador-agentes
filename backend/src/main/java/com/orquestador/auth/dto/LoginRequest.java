package com.orquestador.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "El correo es obligatorio.")
        @Email(message = "Introduce un correo válido.")
        @Size(max = 320, message = "El correo es demasiado largo.")
        String email,
        @NotBlank(message = "La contraseña es obligatoria.")
        @Size(max = 200, message = "La contraseña es demasiado larga.")
        String password) {

    public LoginRequest {
        if (email != null) {
            email = email.trim();
        }
    }
}
