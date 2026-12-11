package com.orquestador.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.users.Role;
import com.orquestador.users.User;
import com.orquestador.users.UserRepository;
import com.orquestador.users.UserService;
import com.orquestador.users.UserStatus;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminSeedServiceTest {

    private static final String PASSWORD = "test-only-password";

    @Mock
    private UserRepository userRepository;

    @Mock
    private UserService userService;

    @Mock
    private AuditService auditService;

    private final PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
    private AppProperties properties;

    @BeforeEach
    void setUp() {
        properties = new AppProperties();
        properties.getAdmin().setEmail("Admin@Example.com");
        properties.getAdmin().setPassword(PASSWORD);
        properties.getAdmin().setDisplayName("Laura Gómez");
    }

    @Test
    void createsAnActiveAdministratorAndDoesNotStoreTheRawPassword() {
        when(userRepository.count()).thenReturn(0L);
        User saved = User.newActiveAdmin(UUID.randomUUID(), "admin@example.com", "Laura Gómez", "hash", Instant.now());
        when(userService.createActiveAdmin(eq("admin@example.com"), eq("Laura Gómez"), any())).thenReturn(saved);

        service().seedIfConfigured();

        verify(userService).createActiveAdmin(eq("admin@example.com"), eq("Laura Gómez"), org.mockito.ArgumentMatchers.argThat(hash ->
                !PASSWORD.equals(hash) && hash.startsWith("$2")));
        verify(auditService).record(saved.getId(), AuditActions.ADMIN_SEEDED, "user", saved.getId().toString(), null, null);
        assertThat(saved.getRole()).isEqualTo(Role.ADMIN);
        assertThat(saved.getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void doesNotResetAnAdministratorThatAlreadyExists() {
        when(userRepository.count()).thenReturn(1L);

        service().seedIfConfigured();

        verify(userService, never()).createActiveAdmin(any(), any(), any());
        verify(auditService, never()).record(any(), any(), any(), any(), any(), any());
    }

    @Test
    void skipsWhenNoEmailIsConfigured() {
        properties.getAdmin().setEmail("  ");

        when(userRepository.count()).thenReturn(0L);

        service().seedIfConfigured();

        verify(userService, never()).createActiveAdmin(any(), any(), any());
    }

    @Test
    void refusesAShortPasswordWithoutCreatingAUser() {
        properties.getAdmin().setPassword("short");

        assertThatThrownBy(() -> service().seedIfConfigured()).isInstanceOf(IllegalStateException.class);
        verify(userService, never()).createActiveAdmin(any(), any(), any());
    }

    @Test
    void toStringDoesNotRevealSecrets() {
        properties.getAdmin().setPassword(PASSWORD);
        properties.getGithub().setClientSecret("github-client-secret-value");

        String printed = properties.toString();

        assertThat(printed).doesNotContain(PASSWORD);
        assertThat(printed).doesNotContain("github-client-secret-value");
        assertThat(printed).contains("passwordConfigured=true");
        assertThat(printed).contains("clientSecretConfigured=true");
    }

    private AdminSeedService service() {
        return new AdminSeedService(properties, userRepository, userService, passwordEncoder, auditService);
    }
}
