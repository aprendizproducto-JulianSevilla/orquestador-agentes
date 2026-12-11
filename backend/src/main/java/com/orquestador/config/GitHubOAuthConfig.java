package com.orquestador.config;

import com.orquestador.auth.GitHubEmailClient;
import com.orquestador.auth.GitHubLoginFailureHandler;
import com.orquestador.auth.GitHubLoginService;
import com.orquestador.auth.GitHubLoginSuccessHandler;
import com.orquestador.auth.GitHubOAuth2UserService;
import com.orquestador.audit.AuditService;
import com.orquestador.auth.AuthService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;

@Configuration
@ConditionalOnExpression(
        "T(org.springframework.util.StringUtils).hasText('${app.github.client-id:}') && "
                + "T(org.springframework.util.StringUtils).hasText('${app.github.client-secret:}')")
public class GitHubOAuthConfig {

    @Bean
    ClientRegistrationRepository clientRegistrationRepository(AppProperties properties) {
        AppProperties.GitHub github = properties.getGithub();
        ClientRegistration registration = ClientRegistration.withRegistrationId("github")
                .clientId(github.getClientId())
                .clientSecret(github.getClientSecret())
                .clientAuthenticationMethod(ClientAuthenticationMethod.CLIENT_SECRET_BASIC)
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("{baseUrl}/login/oauth2/code/{registrationId}")
                .scope("read:user", "user:email")
                .authorizationUri("https://github.com/login/oauth/authorize")
                .tokenUri("https://github.com/login/oauth/access_token")
                .userInfoUri("https://api.github.com/user")
                .userNameAttributeName("id")
                .clientName("GitHub")
                .build();
        return new InMemoryClientRegistrationRepository(registration);
    }

    @Bean
    OAuth2AuthorizedClientRepository authorizedClientRepository() {
        return new HttpSessionOAuth2AuthorizedClientRepository();
    }

    @Bean
    GitHubOAuth2UserService gitHubOAuth2UserService(GitHubEmailClient emailClient) {
        return new GitHubOAuth2UserService(emailClient);
    }

    @Bean
    GitHubLoginSuccessHandler gitHubLoginSuccessHandler(
            GitHubLoginService gitHubLoginService,
            AuthService authService,
            OAuth2AuthorizedClientRepository authorizedClientRepository) {
        return new GitHubLoginSuccessHandler(gitHubLoginService, authService, authorizedClientRepository);
    }

    @Bean
    GitHubLoginFailureHandler gitHubLoginFailureHandler(AuthService authService, AuditService auditService) {
        return new GitHubLoginFailureHandler(authService, auditService);
    }
}
