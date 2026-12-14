/**
 * Creates the first administrator from the configured email and password.
 * If that email already exists, the existing account is left unchanged.
 * @param {object} admin Email, password, and display name from configuration.
 * @returns {Promise<void>} Resolves when the seed check has finished.
 */
import crypto from "node:crypto";
import { recordAudit } from "../audit/auditService.js";
import { hashPassword } from "./passwords.js";
import { normalizeEmail } from "../users/authorization.js";
import { User } from "../users/userModel.js";

const MIN_PASSWORD_LENGTH = 12;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function seedAdmin(settings) {
  const count = await User.countDocuments();
  if (count > 0) {
    console.info("Admin seed skipped because the users collection is not empty");
    return;
  }
  const email = normalizeEmail(settings.admin.email);
  if (!email) {
    console.info("Admin seed skipped because app.admin.email is empty");
    return;
  }
  const password = settings.admin.password;
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`app.admin.password must be at least ${MIN_PASSWORD_LENGTH} characters when app.admin.email is set`);
  }
  if (!EMAIL_PATTERN.test(email)) {
    throw new Error("app.admin.email is not a valid email address");
  }
  let displayName = settings.admin.displayName;
  if (!displayName || !String(displayName).trim()) {
    displayName = "Administrador";
  }
  displayName = String(displayName).trim();
  if (displayName.length > 120) {
    throw new Error("app.admin.display-name must be at most 120 characters");
  }
  const now = new Date();
  const user = await User.create({
    _id: crypto.randomUUID(),
    email,
    displayName,
    passwordHash: await hashPassword(password),
    role: "ADMIN",
    status: "ACTIVE",
    createdAt: now,
    updatedAt: now,
  });
  await recordAudit(user._id, "ADMIN_SEEDED", "user", user._id, null, null);
  console.info(`Seeded initial administrator ${email}`);
}
