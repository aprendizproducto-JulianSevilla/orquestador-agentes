/**
 * Hashea y verifica contraseñas con bcrypt.
 * Un hash ausente se compara con un hash ficticio para mantener un timing similar.
 * @param {string} password Contraseña en claro del formulario de login.
 * @param {string|null} hash Hash almacenado, o null si la cuenta no existe.
 * @returns {Promise<boolean>} Si la contraseña coincide.
 */
import bcrypt from "bcryptjs";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 4);

export function hashPassword(password, rounds = 12) {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || DUMMY_HASH);
}
