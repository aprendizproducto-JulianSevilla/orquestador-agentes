package com.orquestador.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;

class GitHubOAuth2UserServiceTest {

    private static final String ACCESS_TOKEN = "super-secret-token";

    @Test
    void usesTheProfileEmailWithoutCallingGitHubAgain() {
        GitHubEmailClient emailClient = org.mockito.Mockito.mock(GitHubEmailClient.class);
        OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate = request -> profile(Map.of("id", 7, "login", "laura", "email", "laura@example.com"));
        GitHubOAuth2UserService service = new GitHubOAuth2UserService(delegate, emailClient);

        OAuth2User user = service.loadUser(request());

        assertThat(user.<String>getAttribute("email")).isEqualTo("laura@example.com");
        assertThat(user.getAttributes().values()).doesNotContain(ACCESS_TOKEN);
        verify(emailClient, never()).primaryVerifiedEmail(org.mockito.ArgumentMatchers.any());
    }

    @Test
    void addsAVerifiedEmailAndDoesNotExposeTheAccessToken() {
        GitHubEmailClient emailClient = org.mockito.Mockito.mock(GitHubEmailClient.class);
        when(emailClient.primaryVerifiedEmail(ACCESS_TOKEN)).thenReturn(Optional.of("laura@example.com"));
        OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate = request -> profile(Map.of("id", 7, "login", "laura"));
        GitHubOAuth2UserService service = new GitHubOAuth2UserService(delegate, emailClient);

        OAuth2User user = service.loadUser(request());

        assertThat(user.<String>getAttribute("email")).isEqualTo("laura@example.com");
        assertThat(user.getAttributes().values()).doesNotContain(ACCESS_TOKEN);
        assertThat(user.getName()).isEqualTo("7");
    }

    @Test
    void choosesThePrimaryVerifiedEmail() {
        Optional<String> email = GitHubEmailClient.choose(List.of(
                new GitHubEmailClient.GitHubEmail("other@example.com", false, true),
                new GitHubEmailClient.GitHubEmail("primary@example.com", true, true),
                new GitHubEmailClient.GitHubEmail("hidden@example.com", true, false)));

        assertThat(email).contains("primary@example.com");
    }

    private static OAuth2UserRequest request() {
        ClientRegistration registration = ClientRegistration.withRegistrationId("github")
                .clientId("client")
                .clientSecret("client-secret")
                .authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
                .redirectUri("http://localhost/callback")
                .authorizationUri("https://github.com/login/oauth/authorize")
                .tokenUri("https://github.com/login/oauth/access_token")
                .userInfoUri("https://api.github.com/user")
                .userNameAttributeName("id")
                .build();
        OAuth2AccessToken token = new OAuth2AccessToken(OAuth2AccessToken.TokenType.BEARER, ACCESS_TOKEN, Instant.now(), null);
        return new OAuth2UserRequest(registration, token);
    }

    private static OAuth2User profile(Map<String, Object> attributes) {
        return new DefaultOAuth2User(List.of(), attributes, "id");
    }
}
