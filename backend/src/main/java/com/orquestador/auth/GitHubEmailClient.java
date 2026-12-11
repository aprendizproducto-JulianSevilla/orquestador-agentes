package com.orquestador.auth;

import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

@Component
public class GitHubEmailClient {

    private static final Logger log = LoggerFactory.getLogger(GitHubEmailClient.class);
    private static final ParameterizedTypeReference<List<GitHubEmail>> EMAILS = new ParameterizedTypeReference<>() {
    };

    private final RestClient restClient;

    public GitHubEmailClient(RestClient.Builder builder) {
        this.restClient = builder.baseUrl("https://api.github.com").build();
    }

    public Optional<String> primaryVerifiedEmail(String accessToken) {
        if (accessToken == null || accessToken.isBlank()) {
            return Optional.empty();
        }
        try {
            List<GitHubEmail> emails = restClient.get()
                    .uri("/user/emails")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .header(HttpHeaders.ACCEPT, "application/vnd.github+json")
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .retrieve()
                    .body(EMAILS);
            return choose(emails);
        } catch (RestClientResponseException exception) {
            log.warn("GitHub email lookup failed with status {}", exception.getStatusCode().value());
            return Optional.empty();
        }
    }

    static Optional<String> choose(List<GitHubEmail> emails) {
        if (emails == null || emails.isEmpty()) {
            return Optional.empty();
        }
        Optional<String> primary = emails.stream()
                .filter(email -> email.verified() && email.primary())
                .map(GitHubEmail::email)
                .filter(GitHubEmailClient::hasText)
                .findFirst();
        if (primary.isPresent()) {
            return primary;
        }
        return emails.stream()
                .filter(GitHubEmail::verified)
                .map(GitHubEmail::email)
                .filter(GitHubEmailClient::hasText)
                .findFirst();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    public record GitHubEmail(String email, boolean primary, boolean verified) {
    }
}
