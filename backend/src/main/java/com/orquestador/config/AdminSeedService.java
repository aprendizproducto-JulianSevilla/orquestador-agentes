package com.orquestador.config;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.users.Emails;
import com.orquestador.users.User;
import com.orquestador.users.UserRepository;
import com.orquestador.users.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AdminSeedService {

    static final int MIN_PASSWORD_LENGTH = 12;

    private static final Logger log = LoggerFactory.getLogger(AdminSeedService.class);

    private final AppProperties properties;
    private final UserRepository userRepository;
    private final UserService userService;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;

    public AdminSeedService(
            AppProperties properties,
            UserRepository userRepository,
            UserService userService,
            PasswordEncoder passwordEncoder,
            AuditService auditService) {
        this.properties = properties;
        this.userRepository = userRepository;
        this.userService = userService;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
    }

    public void seedIfConfigured() {
        if (userRepository.count() > 0) {
            log.info("Admin seed skipped because the users collection is not empty");
            return;
        }
        String email = Emails.normalize(properties.getAdmin().getEmail());
        if (email.isBlank()) {
            log.info("Admin seed skipped because app.admin.email is empty");
            return;
        }
        String password = properties.getAdmin().getPassword();
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalStateException(
                    "app.admin.password must be at least " + MIN_PASSWORD_LENGTH + " characters when app.admin.email is set");
        }
        if (!email.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$")) {
            throw new IllegalStateException("app.admin.email is not a valid email address");
        }
        String displayName = properties.getAdmin().getDisplayName();
        if (displayName == null || displayName.isBlank()) {
            displayName = "Administrador";
        }
        displayName = displayName.trim();
        if (displayName.length() > 120) {
            throw new IllegalStateException("app.admin.display-name must be at most 120 characters");
        }
        User user = userService.createActiveAdmin(email, displayName, passwordEncoder.encode(password));
        auditService.record(user.getId(), AuditActions.ADMIN_SEEDED, "user", user.getId().toString(), null, null);
        log.info("Seeded initial administrator {}", email);
    }
}
