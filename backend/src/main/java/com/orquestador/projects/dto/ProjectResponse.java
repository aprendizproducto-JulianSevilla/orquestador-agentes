package com.orquestador.projects.dto;

import com.orquestador.projects.Project;
import java.time.Instant;
import java.util.UUID;

public record ProjectResponse(
        UUID id,
        String owner,
        String name,
        String repositoryUrl,
        String branch,
        boolean tokenConfigured,
        Instant createdAt) {

    public static ProjectResponse from(Project project) {
        return new ProjectResponse(
                project.getId(),
                project.getOwner(),
                project.getName(),
                project.getRepositoryUrl(),
                project.getBranch(),
                project.hasToken(),
                project.getCreatedAt());
    }
}
