package com.orquestador.auth;

import com.orquestador.common.web.ClientAddress;
import com.orquestador.users.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;

/**
 * Replaces the GitHub OAuth session with the application principal.
 * The GitHub access token is removed before the new session is saved.
 */
public class GitHubLoginSuccessHandler implements AuthenticationSuccessHandler {

    private static final Logger log = LoggerFactory.getLogger(GitHubLoginSuccessHandler.class);

    private final GitHubLoginService gitHubLoginService;
    private final AuthService authService;
    private final OAuth2AuthorizedClientRepository authorizedClientRepository;

    public GitHubLoginSuccessHandler(
            GitHubLoginService gitHubLoginService,
            AuthService authService,
            OAuth2AuthorizedClientRepository authorizedClientRepository) {
        this.gitHubLoginService = gitHubLoginService;
        this.authService = authService;
        this.authorizedClientRepository = authorizedClientRepository;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication) throws IOException {
        if (!(authentication instanceof OAuth2AuthenticationToken oauth)) {
            response.sendRedirect("/login?error=" + LoginErrors.OAUTH);
            return;
        }
        try {
            authorizedClientRepository.removeAuthorizedClient(
                    oauth.getAuthorizedClientRegistrationId(),
                    oauth,
                    request,
                    response);
            OAuth2User user = oauth.getPrincipal();
            GitHubLoginResult result = gitHubLoginService.authenticate(
                    text(user.getAttribute("id")),
                    text(user.getAttribute("login")),
                    text(user.getAttribute("email")),
                    ClientAddress.from(request));
            switch (result) {
                case GitHubLoginResult.Authenticated authenticated -> {
                    UserPrincipal principal = authenticated.principal();
                    Authentication sessionAuthentication = org.springframework.security.authentication.UsernamePasswordAuthenticationToken
                            .authenticated(principal, null, principal.getAuthorities());
                    authService.establishSession(sessionAuthentication, request, response);
                    response.sendRedirect("/");
                }
                case GitHubLoginResult.Rejected rejected -> {
                    authService.discardSession(request);
                    response.sendRedirect("/login?error=" + LoginErrors.publicCode(rejected.code()));
                }
            }
        } catch (RuntimeException exception) {
            log.warn("GitHub login could not be completed: {}", exception.getClass().getSimpleName());
            authService.discardSession(request);
            response.sendRedirect("/login?error=" + LoginErrors.OAUTH);
        }
    }

    private static String text(Object value) {
        if (value == null) {
            return null;
        }
        String text = String.valueOf(value).trim();
        return text.isEmpty() ? null : text;
    }
}
