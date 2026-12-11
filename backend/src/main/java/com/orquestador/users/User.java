package com.orquestador.users;

import java.time.Instant;
import java.util.UUID;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

@Document(collection = "users")
public class User {

    @Id
    private UUID id;

    @Indexed(unique = true)
    private String email;

    private String displayName;

    private String passwordHash;

    private Role role;

    private UserStatus status;

    @Indexed(unique = true, sparse = true)
    private String githubId;

    private String githubLogin;

    private Instant createdAt;

    private Instant updatedAt;

    protected User() {
    }

    public static User newActiveAdmin(UUID id, String email, String displayName, String passwordHash, Instant now) {
        return create(id, email, displayName, passwordHash, Role.ADMIN, UserStatus.ACTIVE, now);
    }

    public static User create(
            UUID id,
            String email,
            String displayName,
            String passwordHash,
            Role role,
            UserStatus status,
            Instant now) {
        User user = new User();
        user.id = id;
        user.email = email;
        user.displayName = displayName;
        user.passwordHash = passwordHash;
        user.role = role;
        user.status = status;
        user.createdAt = now;
        user.updatedAt = now;
        return user;
    }

    public void linkGitHub(String githubId, String githubLogin, Instant now) {
        this.githubId = githubId;
        this.githubLogin = githubLogin;
        this.updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public String getEmail() {
        return email;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public UserStatus getStatus() {
        return status;
    }

    public String getGithubId() {
        return githubId;
    }

    public String getGithubLogin() {
        return githubLogin;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
