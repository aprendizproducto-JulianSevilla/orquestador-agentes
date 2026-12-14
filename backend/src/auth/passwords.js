import bcrypt from "bcryptjs";

const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 4);

export function hashPassword(password, rounds = 12) {
  return bcrypt.hash(password, rounds);
}

export function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || DUMMY_HASH);
}
