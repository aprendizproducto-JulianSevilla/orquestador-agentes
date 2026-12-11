package com.orquestador.auth;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.users.Emails;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import com.orquestador.users.UserRepository;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

@Service
public class GitHubLoginService {

    private final UserRepository userRepository;
    private final AuditService auditService;

    public GitHubLoginService(UserRepository userRepository, AuditService auditService) {
        this.userRepository = userRepository;
        this.auditService = auditService;
    }

    public GitHubLoginResult authenticate(String githubId, String githubLogin, String email, String ipAddress) {
        if (githubId == null || githubId.isBlank()) {
            deny(LoginErrors.GITHUB_PROFILE, ipAddress);
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_PROFILE);
        }
        if (email == null || email.isBlank()) {
            deny(LoginErrors.GITHUB_EMAIL, ipAddress);
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_EMAIL);
        }
        String normalizedGithubId = githubId.trim();
        if (normalizedGithubId.length() > 64) {
            deny(LoginErrors.GITHUB_PROFILE, ipAddress);
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_PROFILE);
        }
        String normalizedEmail = Emails.normalize(email);
        if (normalizedEmail.length() > 320) {
            deny(LoginErrors.GITHUB_EMAIL, ipAddress);
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_EMAIL);
        }
        try {
            GitHubLoginResult result = decide(normalizedGithubId, blankToNull(githubLogin), normalizedEmail, ipAddress);
            if (result instanceof GitHubLoginResult.Rejected rejected) {
                deny(rejected.code(), ipAddress);
            }
            return result;
        } catch (DataIntegrityViolationException exception) {
            deny(LoginErrors.GITHUB_CONFLICT, ipAddress);
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_CONFLICT);
        }
    }

    private GitHubLoginResult decide(String githubId, String githubLogin, String email, String ipAddress) {
        Optional<User> byGitHub = userRepository.findByGithubId(githubId);
        if (byGitHub.isPresent()) {
            return activeOrInactive(byGitHub.get(), false, ipAddress);
        }
        Optional<User> byEmail = userRepository.findByEmail(email);
        if (byEmail.isEmpty()) {
            return new GitHubLoginResult.Rejected(LoginErrors.NOT_INVITED);
        }
        User user = byEmail.get();
        if (user.getStatus() != UserStatus.ACTIVE) {
            return new GitHubLoginResult.Rejected(LoginErrors.INACTIVE);
        }
        if (user.getGithubId() != null && !user.getGithubId().equals(githubId)) {
            return new GitHubLoginResult.Rejected(LoginErrors.GITHUB_CONFLICT);
        }
        boolean linked = false;
        if (user.getGithubId() == null) {
            user.linkGitHub(githubId, githubLogin, Instant.now());
            userRepository.save(user);
            auditService.record(
                    user.getId(),
                    AuditActions.GITHUB_LINKED,
                    "user",
                    user.getId().toString(),
                    LoginErrors.GITHUB,
                    ipAddress);
            linked = true;
        }
        auditService.record(
                user.getId(),
                AuditActions.LOGIN_SUCCESS,
                "session",
                user.getId().toString(),
                LoginErrors.GITHUB,
                ipAddress);
        return new GitHubLoginResult.Authenticated(new UserPrincipal(user), linked);
    }

    private GitHubLoginResult activeOrInactive(User user, boolean linkedAccount, String ipAddress) {
        if (user.getStatus() != UserStatus.ACTIVE) {
            return new GitHubLoginResult.Rejected(LoginErrors.INACTIVE);
        }
        auditService.record(
                user.getId(),
                AuditActions.LOGIN_SUCCESS,
                "session",
                user.getId().toString(),
                LoginErrors.GITHUB,
                ipAddress);
        return new GitHubLoginResult.Authenticated(new UserPrincipal(user), linkedAccount);
    }

    private void deny(String code, String ipAddress) {
        auditService.record(null, AuditActions.LOGIN_DENIED, "session", null, code, ipAddress);
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= 80 ? trimmed : trimmed.substring(0, 80);
    }
}
