/**
 * Cifra un token de GitHub con AES-256-GCM antes de almacenarlo.
 * El id del proyecto es el associated data, así un token no puede moverse a otro proyecto.
 * seal devuelve el iv y el ciphertext. open restaura el token o falla de forma cerrada.
 * @param {string|null} configured Clave Base64 de APP_TOKEN_KEY.
 * @returns {{ isConfigured: Function, seal: Function, open: Function }} Cipher ligado a esa clave.
 */
import crypto from "node:crypto";
import { TokenKeyMissingError, TokenUnreadableError } from "../errors.js";

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export function createTokenCipher(configured) {
  const key = decodeKey(configured);

  return {
    isConfigured() {
      return key != null;
    },
    seal(projectId, plaintext) {
      if (!key) {
        throw new TokenKeyMissingError();
      }
      const iv = crypto.randomBytes(IV_BYTES);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(String(projectId), "utf8"));
      const ciphertext = Buffer.concat([
        cipher.update(String(plaintext), "utf8"),
        cipher.final(),
        cipher.getAuthTag(),
      ]);
      return {
        iv: iv.toString("base64"),
        ciphertext: ciphertext.toString("base64"),
      };
    },
    open(projectId, iv, ciphertext) {
      if (!key) {
        throw new TokenKeyMissingError();
      }
      try {
        const ivBytes = Buffer.from(iv, "base64");
        const payload = Buffer.from(ciphertext, "base64");
        if (ivBytes.length !== IV_BYTES || payload.length <= TAG_BYTES) {
          throw new TokenUnreadableError();
        }
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, ivBytes);
        decipher.setAAD(Buffer.from(String(projectId), "utf8"));
        decipher.setAuthTag(payload.subarray(payload.length - TAG_BYTES));
        const plain = Buffer.concat([
          decipher.update(payload.subarray(0, payload.length - TAG_BYTES)),
          decipher.final(),
        ]);
        return plain.toString("utf8");
      } catch (error) {
        if (error instanceof TokenUnreadableError) {
          throw error;
        }
        throw new TokenUnreadableError();
      }
    },
  };
}

function decodeKey(configured) {
  if (configured == null || String(configured).trim() === "") {
    return null;
  }
  const raw = String(configured).trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw) || raw.length % 4 !== 0) {
    throw new Error("APP_TOKEN_KEY must be Base64.");
  }
  const decoded = Buffer.from(raw, "base64");
  if (decoded.length !== KEY_BYTES) {
    throw new Error("APP_TOKEN_KEY must decode to 32 bytes.");
  }
  return decoded;
}
