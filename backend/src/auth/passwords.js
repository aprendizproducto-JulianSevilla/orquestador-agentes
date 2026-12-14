/**
 * Hashes and checks passwords with bcrypt.
 * A missing hash is compared against a dummy hash so the timing stays similar.
 * @param {string} password Plain password from the login form.
 * @param {string|null} hash Stored hash, or null when the account does not exist.
 * @returns {Promise<boolean>} Whether the password matches.
 */
import bcrypt from "bcryptjs";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 4);

export function hashPassword(password, rounds = 12) {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || DUMMY_HASH);
}
