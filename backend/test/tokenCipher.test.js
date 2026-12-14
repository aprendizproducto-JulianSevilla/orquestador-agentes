import { describe, expect, it } from "vitest";
import { createTokenCipher } from "../src/crypto/tokenCipher.js";
import { TokenKeyMissingError, TokenUnreadableError } from "../src/errors.js";

const KEY = Buffer.alloc(32, 7).toString("base64");

describe("token cipher", () => {
  it("seals a token and opens it with the project id", () => {
    const cipher = createTokenCipher(KEY);
    const sealed = cipher.seal("project-1", "ghp_example");
    expect(sealed.iv).not.toBe(sealed.ciphertext);
    expect(cipher.open("project-1", sealed.iv, sealed.ciphertext)).toBe("ghp_example");
  });

  it("rejects a ciphertext opened with another project id", () => {
    const cipher = createTokenCipher(KEY);
    const sealed = cipher.seal("project-1", "ghp_example");
    expect(() => cipher.open("project-2", sealed.iv, sealed.ciphertext)).toThrow(TokenUnreadableError);
  });

  it("stays unconfigured when the key is empty", () => {
    const cipher = createTokenCipher("");
    expect(cipher.isConfigured()).toBe(false);
    expect(() => cipher.seal("project-1", "secret")).toThrow(TokenKeyMissingError);
  });

  it("rejects a key that is not 32 bytes", () => {
    expect(() => createTokenCipher(Buffer.from("short").toString("base64"))).toThrow(/32 bytes/);
  });
});
