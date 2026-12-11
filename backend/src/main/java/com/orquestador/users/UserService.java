package com.orquestador.users;

import java.time.Instant;
import java.util.UUID;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class UserService implements UserDetailsService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) {
        User user = userRepository.findByEmail(Emails.normalize(email))
                .orElseThrow(() -> new UsernameNotFoundException("unknown"));
        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new DisabledException("inactive");
        }
        if (user.getPasswordHash() == null || user.getPasswordHash().isBlank()) {
            throw new BadCredentialsException("rejected");
        }
        return new DatabaseUserDetails(user);
    }

    public User createActiveAdmin(String email, String displayName, String passwordHash) {
        User user = User.newActiveAdmin(
                UUID.randomUUID(),
                Emails.normalize(email),
                displayName,
                passwordHash,
                Instant.now());
        return userRepository.save(user);
    }
}
