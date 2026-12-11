package com.orquestador.users;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    private UserRepository userRepository;

    private UserService userService;

    @BeforeEach
    void setUp() {
        userService = new UserService(userRepository);
    }

    @Test
    void loadsAnActiveUserWithoutPuttingTheHashOnTheSessionPrincipal() {
        User user = activeAdmin("admin@example.com", "stored-hash");
        when(userRepository.findByEmail("admin@example.com")).thenReturn(Optional.of(user));

        DatabaseUserDetails details = (DatabaseUserDetails) userService.loadUserByUsername(" Admin@Example.com ");

        assertThat(details.getPassword()).isEqualTo("stored-hash");
        assertThat(details.principal().getPassword()).isNull();
        assertThat(details.principal().getEmail()).isEqualTo("admin@example.com");
        assertThat(details.getAuthorities()).extracting("authority").containsExactly("ROLE_ADMIN");
    }

    @Test
    void rejectsAnUnknownEmail() {
        when(userRepository.findByEmail("missing@example.com")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> userService.loadUserByUsername("missing@example.com"))
                .isInstanceOf(UsernameNotFoundException.class);
    }

    @Test
    void rejectsAnInvitedUser() {
        User user = User.create(
                UUID.randomUUID(),
                "invited@example.com",
                "Invitado",
                "hash",
                Role.MEMBER,
                UserStatus.INVITED,
                Instant.now());
        when(userRepository.findByEmail("invited@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.loadUserByUsername("invited@example.com"))
                .isInstanceOf(DisabledException.class);
    }

    @Test
    void rejectsAGitHubOnlyAccountOnThePasswordPath() {
        User user = User.create(
                UUID.randomUUID(),
                "github@example.com",
                "GitHub",
                null,
                Role.MEMBER,
                UserStatus.ACTIVE,
                Instant.now());
        when(userRepository.findByEmail("github@example.com")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> userService.loadUserByUsername("github@example.com"))
                .isInstanceOf(BadCredentialsException.class);
    }

    private static User activeAdmin(String email, String passwordHash) {
        return User.newActiveAdmin(UUID.randomUUID(), email, "Admin", passwordHash, Instant.now());
    }
}
