package com.orquestador.projects;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "projects")
public class Project {

    @Id
    private UUID id;

    private String owner;

    private String name;

    private String repositoryUrl;

    private String branch;

    private String tokenIv;

    private String tokenCiphertext;

    private UUID createdBy;

    private Instant createdAt;

    private Instant updatedAt;

    protected Project() {
    }

    public static Project create(
            UUID id,
            String owner,
            String name,
            String repositoryUrl,
            String branch,
            String tokenIv,
            String tokenCiphertext,
            UUID createdBy,
            Instant now) {
        Project project = new Project();
        project.id = id;
        project.owner = owner;
        project.name = name;
        project.repositoryUrl = repositoryUrl;
        project.branch = branch;
        project.tokenIv = tokenIv;
        project.tokenCiphertext = tokenCiphertext;
        project.createdBy = createdBy;
        project.createdAt = now;
        project.updatedAt = now;
        return project;
    }

    public boolean hasToken() {
        return tokenCiphertext != null && !tokenCiphertext.isBlank();
    }

    public UUID getId() {
        return id;
    }

    public String getOwner() {
        return owner;
    }

    public String getName() {
        return name;
    }

    public String getRepositoryUrl() {
        return repositoryUrl;
    }

    public String getBranch() {
        return branch;
    }

    public String getTokenIv() {
        return tokenIv;
    }

    public String getTokenCiphertext() {
        return tokenCiphertext;
    }

    public UUID getCreatedBy() {
        return createdBy;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
