package com.orquestador.auth;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.common.web.ClientAddress;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;

public class GitHubLoginFailureHandler implements AuthenticationFailureHandler {

    private static final Logger log = LoggerFactory.getLogger(GitHubLoginFailureHandler.class);

    private final AuthService authService;
    private final AuditService auditService;

    public GitHubLoginFailureHandler(AuthService authService, AuditService auditService) {
        this.authService = authService;
        this.auditService = auditService;
    }

    @Override
    public void onAuthenticationFailure(
            HttpServletRequest request,
            HttpServletResponse response,
            AuthenticationException exception) throws IOException {
        log.warn("GitHub login failed: {}", exception.getClass().getSimpleName());
        auditService.record(
                null,
                AuditActions.LOGIN_DENIED,
                "session",
                null,
                LoginErrors.OAUTH,
                ClientAddress.from(request));
        authService.discardSession(request);
        response.sendRedirect("/login?error=" + LoginErrors.OAUTH);
    }
}
