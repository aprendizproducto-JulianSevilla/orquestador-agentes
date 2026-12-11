package com.orquestador.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Operator settings. {@code toString} never includes the admin password, the GitHub client secret, or the token key.
 */
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private final Admin admin = new Admin();
    private final GitHub github = new GitHub();
    private final Crypto crypto = new Crypto();

    public Admin getAdmin() {
        return admin;
    }

    public GitHub getGithub() {
        return github;
    }

    public Crypto getCrypto() {
        return crypto;
    }

    @Override
    public String toString() {
        return "AppProperties[admin=" + admin + ", github=" + github + ", crypto=" + crypto + "]";
    }

    public static class Admin {

        private String email = "";
        private String password = "";
        private String displayName = "Administrador";

        public String getEmail() {
            return email;
        }

        public void setEmail(String email) {
            this.email = email;
        }

        public String getPassword() {
            return password;
        }

        public void setPassword(String password) {
            this.password = password;
        }

        public String getDisplayName() {
            return displayName;
        }

        public void setDisplayName(String displayName) {
            this.displayName = displayName;
        }

        @Override
        public String toString() {
            return "Admin[email=" + email + ", displayName=" + displayName + ", passwordConfigured="
                    + (password != null && !password.isBlank()) + "]";
        }
    }

    public static class GitHub {

        private String clientId = "";
        private String clientSecret = "";

        public String getClientId() {
            return clientId;
        }

        public void setClientId(String clientId) {
            this.clientId = clientId;
        }

        public String getClientSecret() {
            return clientSecret;
        }

        public void setClientSecret(String clientSecret) {
            this.clientSecret = clientSecret;
        }

        @Override
        public String toString() {
            return "GitHub[clientId=" + clientId + ", clientSecretConfigured="
                    + (clientSecret != null && !clientSecret.isBlank()) + "]";
        }
    }

    public static class Crypto {

        private String tokenKey = "";

        public String getTokenKey() {
            return tokenKey;
        }

        public void setTokenKey(String tokenKey) {
            this.tokenKey = tokenKey;
        }

        @Override
        public String toString() {
            return "Crypto[tokenKeyConfigured=" + (tokenKey != null && !tokenKey.isBlank()) + "]";
        }
    }
}
