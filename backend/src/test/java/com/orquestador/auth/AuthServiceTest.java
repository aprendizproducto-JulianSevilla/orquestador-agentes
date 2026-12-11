package com.orquestador.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.auth.dto.CurrentUserResponse;
import com.orquestador.auth.dto.LoginRequest;
import com.orquestador.users.DatabaseUserDetails;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserPrincipal;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String RAW_PASSWORD = "s3cret-value-not-for-logs";

    @Mock
    private AuthenticationManager authenticationManager;

    @Mock
    private SecurityContextRepository securityContextRepository;

    @Mock
    private AuditService auditService;

    private AuthService authService;

    @BeforeEach
    void setUp() {
        authService = new AuthService(authenticationManager, securityContextRepository, auditService);
    }

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void startsASessionWithoutThePasswordOrItsHash() {
        User user = User.newActiveAdmin(UUID.randomUUID(), "admin@example.com", "Laura Gómez", "stored-hash", Instant.now());
        DatabaseUserDetails details = new DatabaseUserDetails(user);
        Authentication authenticated = UsernamePasswordAuthenticationToken.authenticated(
                details, RAW_PASSWORD, details.getAuthorities());
        when(authenticationManager.authenticate(any())).thenReturn(authenticated);

        CurrentUserResponse response = authService.login(
                new LoginRequest(" Admin@Example.com ", RAW_PASSWORD),
                new MockHttpServletRequest(),
                new MockHttpServletResponse());

        assertThat(response.email()).isEqualTo("admin@example.com");
        assertThat(response.role()).isEqualTo(Role.ADMIN);
        assertThat(response.displayName()).isEqualTo("Laura Gómez");

        ArgumentCaptor<SecurityContext> context = ArgumentCaptor.forClass(SecurityContext.class);
        verify(securityContextRepository).saveContext(context.capture(), any(), any());
        Authentication sessionAuthentication = context.getValue().getAuthentication();
        assertThat(sessionAuthentication.getPrincipal()).isInstanceOf(UserPrincipal.class);
        assertThat(sessionAuthentication.getCredentials()).isNull();
        assertThat(((UserPrincipal) sessionAuthentication.getPrincipal()).getPassword()).isNull();
        verify(auditService).record(
                user.getId(),
                AuditActions.LOGIN_SUCCESS,
                "session",
                user.getId().toString(),
                LoginErrors.PASSWORD,
                "127.0.0.1");
    }

    @Test
    void reportsOneFailureForAWrongPasswordAndDoesNotRecordTheSecret() {
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("rejected"));

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("admin@example.com", RAW_PASSWORD),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
                .isInstanceOf(AuthRejectedException.class);

        verify(auditService).record(null, AuditActions.LOGIN_FAILURE, "session", null, LoginErrors.REJECTED, "127.0.0.1");
    }

    @Test
    void recordsAnInactiveAccountWithoutADistinctHttpError() {
        when(authenticationManager.authenticate(any())).thenThrow(new DisabledException("inactive"));

        assertThatThrownBy(() -> authService.login(
                new LoginRequest("admin@example.com", RAW_PASSWORD),
                new MockHttpServletRequest(),
                new MockHttpServletResponse()))
                .isInstanceOf(AuthRejectedException.class);

        verify(auditService).record(null, AuditActions.LOGIN_FAILURE, "session", null, LoginErrors.INACTIVE, "127.0.0.1");
    }
}
