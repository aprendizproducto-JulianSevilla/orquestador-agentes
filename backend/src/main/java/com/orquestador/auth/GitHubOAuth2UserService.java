package com.orquestador.auth;

import java.util.HashMap;
import java.util.Map;
import org.springframework.security.oauth2.client.userinfo.DefaultOAuth2UserService;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserRequest;
import org.springframework.security.oauth2.client.userinfo.OAuth2UserService;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.security.oauth2.core.user.OAuth2User;

public class GitHubOAuth2UserService implements OAuth2UserService<OAuth2UserRequest, OAuth2User> {

    private final OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate;
    private final GitHubEmailClient emailClient;

    public GitHubOAuth2UserService(GitHubEmailClient emailClient) {
        this(new DefaultOAuth2UserService(), emailClient);
    }

    GitHubOAuth2UserService(OAuth2UserService<OAuth2UserRequest, OAuth2User> delegate, GitHubEmailClient emailClient) {
        this.delegate = delegate;
        this.emailClient = emailClient;
    }

    @Override
    public OAuth2User loadUser(OAuth2UserRequest userRequest) {
        OAuth2User user = delegate.loadUser(userRequest);
        Map<String, Object> attributes = new HashMap<>(user.getAttributes());
        if (!hasText(attributes.get("email"))) {
            emailClient.primaryVerifiedEmail(userRequest.getAccessToken().getTokenValue())
                    .ifPresent(email -> attributes.put("email", email));
        }
        return new DefaultOAuth2User(user.getAuthorities(), attributes, "id");
    }

    private static boolean hasText(Object value) {
        return value instanceof String text && !text.isBlank();
    }
}
