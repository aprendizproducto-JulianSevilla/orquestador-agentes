package com.orquestador.projects.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ConnectProjectRequest(
        @NotBlank(message = "La URL del repositorio es obligatoria.")
        @Size(max = 300, message = "La URL es demasiado larga.")
        String repositoryUrl,
        @NotBlank(message = "La rama es obligatoria.")
        @Size(max = 250, message = "La rama es demasiado larga.")
        String branch,
        @Size(max = 500, message = "El token es demasiado largo.")
        String token) {

    public ConnectProjectRequest {
        if (repositoryUrl != null) {
            repositoryUrl = repositoryUrl.trim();
        }
        if (branch != null) {
            branch = branch.trim();
        }
        if (token != null) {
            token = token.trim();
            if (token.isEmpty()) {
                token = null;
            }
        }
    }

    @Override
    public String toString() {
        return "ConnectProjectRequest[repositoryUrl=" + repositoryUrl + ", branch=" + branch
                + ", tokenConfigured=" + (token != null) + "]";
    }
}
