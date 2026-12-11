package com.orquestador.crypto;

import com.orquestador.config.AppProperties;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * AES-256-GCM for repository tokens. The project id is bound as associated data.
 */
@Component
public class TokenCipher {

    static final int KEY_BYTES = 32;
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final String TRANSFORMATION = "AES/GCM/NoPadding";

    private final SecureRandom random = new SecureRandom();
    private final SecretKey key;

    public TokenCipher(AppProperties properties) {
        this.key = decode(properties.getCrypto().getTokenKey());
    }

    public boolean isConfigured() {
        return key != null;
    }

    public SealedToken seal(UUID projectId, String plaintext) {
        if (key == null) {
            throw new TokenKeyMissingException();
        }
        byte[] iv = new byte[IV_BYTES];
        random.nextBytes(iv);
        byte[] ciphertext = transform(Cipher.ENCRYPT_MODE, iv, projectId, plaintext.getBytes(StandardCharsets.UTF_8));
        return new SealedToken(encode(iv), encode(ciphertext));
    }

    public String open(UUID projectId, String iv, String ciphertext) {
        if (key == null) {
            throw new TokenKeyMissingException();
        }
        try {
            byte[] plain = transform(
                    Cipher.DECRYPT_MODE,
                    decodeBytes(iv),
                    projectId,
                    decodeBytes(ciphertext));
            return new String(plain, StandardCharsets.UTF_8);
        } catch (IllegalArgumentException exception) {
            throw new TokenUnreadableException();
        }
    }

    private byte[] transform(int mode, byte[] iv, UUID projectId, byte[] input) {
        try {
            Cipher cipher = Cipher.getInstance(TRANSFORMATION);
            cipher.init(mode, key, new GCMParameterSpec(TAG_BITS, iv));
            cipher.updateAAD(projectId.toString().getBytes(StandardCharsets.UTF_8));
            return cipher.doFinal(input);
        } catch (GeneralSecurityException exception) {
            throw new TokenUnreadableException();
        }
    }

    private static SecretKey decode(String configured) {
        if (configured == null || configured.isBlank()) {
            return null;
        }
        byte[] raw;
        try {
            raw = Base64.getDecoder().decode(configured.trim());
        } catch (IllegalArgumentException exception) {
            throw new IllegalStateException("APP_TOKEN_KEY must be Base64.");
        }
        if (raw.length != KEY_BYTES) {
            throw new IllegalStateException("APP_TOKEN_KEY must decode to 32 bytes.");
        }
        return new SecretKeySpec(raw, "AES");
    }

    private static String encode(byte[] value) {
        return Base64.getEncoder().encodeToString(value);
    }

    private static byte[] decodeBytes(String value) {
        return Base64.getDecoder().decode(value);
    }

    public record SealedToken(String iv, String ciphertext) {
    }
}
