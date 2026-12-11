package com.orquestador.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserRepository;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class GitHubLoginServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditService auditService;

    private GitHubLoginService service;

    @BeforeEach
    void setUp() {
        service = new GitHubLoginService(userRepository, auditService);
    }

    @Test
    void linksAnActiveInvitedUserAndDoesNotKeepAToken() {
        User user = User.create(
                UUID.randomUUID(),
                "laura@example.com",
                "Laura Gómez",
                "hash",
                Role.ADMIN,
                UserStatus.ACTIVE,
                Instant.now());
        when(userRepository.findByGithubId("42")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("laura@example.com")).thenReturn(Optional.of(user));

        GitHubLoginResult result = service.authenticate("42", "laura", "Laura@Example.com", "10.0.0.8");

        assertThat(result).isInstanceOf(GitHubLoginResult.Authenticated.class);
        GitHubLoginResult.Authenticated authenticated = (GitHubLoginResult.Authenticated) result;
        assertThat(authenticated.linkedAccount()).isTrue();
        assertThat(authenticated.principal().getPassword()).isNull();
        assertThat(user.getGithubId()).isEqualTo("42");
        assertThat(user.getGithubLogin()).isEqualTo("laura");
        verify(auditService).record(user.getId(), AuditActions.GITHUB_LINKED, "user", user.getId().toString(), LoginErrors.GITHUB, "10.0.0.8");
        verify(auditService).record(user.getId(), AuditActions.LOGIN_SUCCESS, "session", user.getId().toString(), LoginErrors.GITHUB, "10.0.0.8");
    }

    @Test
    void doesNotCreateAUserWhoWasNotInvited() {
        when(userRepository.findByGithubId("7")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("stranger@example.com")).thenReturn(Optional.empty());

        GitHubLoginResult result = service.authenticate("7", "stranger", "stranger@example.com", null);

        assertThat(result).isEqualTo(new GitHubLoginResult.Rejected(LoginErrors.NOT_INVITED));
        verify(userRepository, never()).save(any());
        verify(auditService).record(null, AuditActions.LOGIN_DENIED, "session", null, LoginErrors.NOT_INVITED, null);
    }

    @Test
    void refusesAnInvitedUserUntilTheAccountIsActive() {
        User user = User.create(
                UUID.randomUUID(),
                "ana@example.com",
                "Ana",
                null,
                Role.MEMBER,
                UserStatus.INVITED,
                Instant.now());
        when(userRepository.findByGithubId("9")).thenReturn(Optional.empty());
        when(userRepository.findByEmail("ana@example.com")).thenReturn(Optional.of(user));

        GitHubLoginResult result = service.authenticate("9", "ana", "ana@example.com", null);

        assertThat(result).isEqualTo(new GitHubLoginResult.Rejected(LoginErrors.INACTIVE));
        assertThat(user.getGithubId()).isNull();
        verify(auditService).record(null, AuditActions.LOGIN_DENIED, "session", null, LoginErrors.INACTIVE, null);
    }

    @Test
    void signsInWhenTheGitHubAccountIsAlreadyLinked() {
        User user = User.create(
                UUID.randomUUID(),
                "carlos@example.com",
                "Carlos",
                "hash",
                Role.MEMBER,
                UserStatus.ACTIVE,
                Instant.now());
        user.linkGitHub("11", "carlos", Instant.now());
        when(userRepository.findByGithubId("11")).thenReturn(Optional.of(user));

        GitHubLoginResult result = service.authenticate("11", "carlos", "carlos@example.com", null);

        assertThat(result).isInstanceOf(GitHubLoginResult.Authenticated.class);
        assertThat(((GitHubLoginResult.Authenticated) result).linkedAccount()).isFalse();
        verify(userRepository, never()).save(any());
    }

    @Test
    void rejectsAMissingVerifiedEmail() {
        GitHubLoginResult result = service.authenticate("11", "carlos", "  ", null);

        assertThat(result).isEqualTo(new GitHubLoginResult.Rejected(LoginErrors.GITHUB_EMAIL));
        verify(userRepository, never()).findByEmail(any());
    }
}
