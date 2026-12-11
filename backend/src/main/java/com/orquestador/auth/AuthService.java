package com.orquestador.auth;

import com.orquestador.audit.AuditActions;
import com.orquestador.audit.AuditService;
import com.orquestador.auth.dto.CurrentUserResponse;
import com.orquestador.auth.dto.LoginRequest;
import com.orquestador.common.web.ClientAddress;
import com.orquestador.users.DatabaseUserDetails;
import com.orquestador.users.Emails;
import com.orquestador.users.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository;
    private final AuditService auditService;

    public AuthService(
            AuthenticationManager authenticationManager,
            SecurityContextRepository securityContextRepository,
            AuditService auditService) {
        this.authenticationManager = authenticationManager;
        this.securityContextRepository = securityContextRepository;
        this.auditService = auditService;
    }

    public CurrentUserResponse login(LoginRequest request, HttpServletRequest httpRequest, HttpServletResponse httpResponse) {
        String email = Emails.normalize(request.email());
        try {
            Authentication authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(email, request.password()));
            UserPrincipal principal = ((DatabaseUserDetails) authentication.getPrincipal()).principal();
            Authentication sessionAuthentication = UsernamePasswordAuthenticationToken.authenticated(
                    principal, null, principal.getAuthorities());
            establishSession(sessionAuthentication, httpRequest, httpResponse);
            auditService.record(
                    principal.getId(),
                    AuditActions.LOGIN_SUCCESS,
                    "session",
                    principal.getId().toString(),
                    LoginErrors.PASSWORD,
                    ClientAddress.from(httpRequest));
            return CurrentUserResponse.from(principal);
        } catch (AuthenticationException exception) {
            log.debug("Password login rejected: {}", exception.getClass().getSimpleName());
            auditService.record(
                    null,
                    AuditActions.LOGIN_FAILURE,
                    "session",
                    null,
                    failureCode(exception),
                    ClientAddress.from(httpRequest));
            throw new AuthRejectedException();
        }
    }

    public void establishSession(Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        HttpSession existing = request.getSession(false);
        if (existing != null) {
            request.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);
    }

    public void discardSession(HttpServletRequest request) {
        SecurityContextHolder.clearContext();
        HttpSession existing = request.getSession(false);
        if (existing != null) {
            try {
                existing.invalidate();
            } catch (IllegalStateException ignored) {
                // The session was already invalidated while dropping the GitHub token.
            }
        }
    }

    private String failureCode(AuthenticationException exception) {
        if (exception instanceof DisabledException) {
            return LoginErrors.INACTIVE;
        }
        return LoginErrors.REJECTED;
    }
}
