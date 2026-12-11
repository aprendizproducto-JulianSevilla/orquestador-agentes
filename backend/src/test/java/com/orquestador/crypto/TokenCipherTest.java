package com.orquestador.crypto;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orquestador.config.AppProperties;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TokenCipherTest {

    private static final String TOKEN = "ghp_test_token_value_123456";

    @Test
    void sealsAndOpensWithTheProjectIdAsAssociatedData() {
        TokenCipher cipher = cipher(key());
        UUID projectId = UUID.randomUUID();

        TokenCipher.SealedToken first = cipher.seal(projectId, TOKEN);
        TokenCipher.SealedToken second = cipher.seal(projectId, TOKEN);

        assertThat(cipher.open(projectId, first.iv(), first.ciphertext())).isEqualTo(TOKEN);
        assertThat(first.ciphertext()).isNotEqualTo(second.ciphertext());
        assertThat(new String(Base64.getDecoder().decode(first.ciphertext()), StandardCharsets.UTF_8)).doesNotContain(TOKEN);
        assertThat(cipher.toString()).doesNotContain(TOKEN);
    }

    @Test
    void rejectsACiphertextMovedToAnotherProject() {
        TokenCipher cipher = cipher(key());
        UUID projectId = UUID.randomUUID();
        TokenCipher.SealedToken sealed = cipher.seal(projectId, TOKEN);

        assertThatThrownBy(() -> cipher.open(UUID.randomUUID(), sealed.iv(), sealed.ciphertext()))
                .isInstanceOf(TokenUnreadableException.class);
    }

    @Test
    void rejectsATamperedCiphertext() {
        TokenCipher cipher = cipher(key());
        UUID projectId = UUID.randomUUID();
        TokenCipher.SealedToken sealed = cipher.seal(projectId, TOKEN);
        String tampered = sealed.ciphertext().substring(0, sealed.ciphertext().length() - 2) + "aa";

        assertThatThrownBy(() -> cipher.open(projectId, sealed.iv(), tampered))
                .isInstanceOf(TokenUnreadableException.class);
    }

    @Test
    void refusesToSealWhenTheKeyIsMissing() {
        TokenCipher cipher = cipher("");

        assertThat(cipher.isConfigured()).isFalse();
        assertThatThrownBy(() -> cipher.seal(UUID.randomUUID(), TOKEN))
                .isInstanceOf(TokenKeyMissingException.class);
    }

    @Test
    void rejectsAKeyThatIsNotThirtyTwoBytes() {
        assertThatThrownBy(() -> cipher(Base64.getEncoder().encodeToString(new byte[] {1, 2, 3})))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void keepsTheKeyOutOfThePropertiesText() {
        String encoded = key();
        AppProperties properties = new AppProperties();
        properties.getCrypto().setTokenKey(encoded);

        assertThat(properties.toString()).doesNotContain(encoded);
        assertThat(properties.getCrypto().toString()).doesNotContain(encoded);
    }

    private static TokenCipher cipher(String encodedKey) {
        AppProperties properties = new AppProperties();
        properties.getCrypto().setTokenKey(encodedKey);
        return new TokenCipher(properties);
    }

    private static String key() {
        byte[] raw = new byte[TokenCipher.KEY_BYTES];
        Arrays.fill(raw, (byte) 7);
        return Base64.getEncoder().encodeToString(raw);
    }
}
