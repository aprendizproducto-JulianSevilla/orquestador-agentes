/**
 * Invita personas, lista quién conserva acceso y cambia o quita un rol.
 * Solo un administrador puede llamar estas operaciones.
 * Una invitación guarda un hash de contraseña y nunca lo devuelve.
 * El llamador no puede quitarse su propio acceso y el último administrador se mantiene.
 * Una cuenta deshabilitada puede invitarse de nuevo. Un email activo no se duplica.
 * La contraseña almacenada es un hash. La respuesta solo incluye el perfil público.
 *
 * @returns {object} list, invite, updateRole y remove.
 */
import crypto from "node:crypto";
import mongoose from "mongoose";
import { recordAudit } from "../audit/auditService.js";
import { HttpError, forbidden, validationError } from "../errors.js";
import { hashPassword } from "../auth/passwords.js";
import { canManageProjects, normalizeEmail } from "./authorization.js";
import { User } from "./userModel.js";

const ROLES = ["ADMIN", "MEMBER", "READONLY"];
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 12;

export function createUserService() {
  return { list, invite, updateRole, remove };
}

async function list(user) {
  requireAdmin(user);
  const people = await User.find({ status: { $ne: "DISABLED" } }).sort({ createdAt: 1 });
  return people.map((person) => toPerson(person, user.id));
}

async function invite(user, body, ipAddress) {
  requireAdmin(user);
  const errors = validateInvite(body);
  if (errors.length > 0) {
    throw validationError(errors);
  }
  const email = normalizeEmail(body.email);
  const role = body.role;
  const existing = await User.findOne({ email });
  if (existing && existing.status !== "DISABLED") {
    throw emailTaken();
  }
  const now = new Date();
  const passwordHash = await hashPassword(body.password);
  const displayName = displayNameFromEmail(email);
  const saved = existing
    ? await revive(existing, { role, passwordHash, displayName, now })
    : await User.create({
      _id: crypto.randomUUID(),
      email,
      displayName,
      passwordHash,
      role,
      status: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    });
  await recordAudit(user.id, "USER_INVITED", "user", saved._id, role, ipAddress);
  return toPerson(saved, user.id);
}

async function updateRole(user, userId, body, ipAddress) {
  requireAdmin(user);
  const role = body && typeof body.role === "string" ? body.role : "";
  if (!ROLES.includes(role)) {
    throw validationError([{ field: "role", message: "Elige un rol válido." }]);
  }
  const target = await User.findById(userId);
  if (!target || target.status === "DISABLED") {
    throw userNotFound();
  }
  if (target.role === "ADMIN" && role !== "ADMIN") {
    await requireAnotherAdmin(target._id);
  }
  target.role = role;
  target.updatedAt = new Date();
  await target.save();
  await recordAudit(user.id, "USER_ROLE_CHANGED", "user", target._id, role, ipAddress);
  return toPerson(target, user.id);
}

async function remove(user, userId, ipAddress) {
  requireAdmin(user);
  if (userId === user.id) {
    throw cannotRemoveSelf();
  }
  const target = await User.findById(userId);
  if (!target || target.status === "DISABLED") {
    throw userNotFound();
  }
  if (target.role === "ADMIN") {
    await requireAnotherAdmin(target._id);
  }
  target.status = "DISABLED";
  target.updatedAt = new Date();
  await target.save();
  if (mongoose.models.Session) {
    await mongoose.models.Session.deleteMany({ userId: target._id });
  }
  await recordAudit(user.id, "USER_REMOVED", "user", target._id, target.role, ipAddress);
}

function requireAdmin(user) {
  if (!user || !canManageProjects(user.role)) {
    throw forbidden();
  }
}

async function requireAnotherAdmin(userId) {
  const others = await User.countDocuments({ role: "ADMIN", status: "ACTIVE", _id: { $ne: userId } });
  if (others === 0) {
    throw lastAdmin();
  }
}

async function revive(existing, { role, passwordHash, displayName, now }) {
  existing.role = role;
  existing.passwordHash = passwordHash;
  existing.displayName = displayName;
  existing.status = "ACTIVE";
  existing.updatedAt = now;
  await existing.save();
  return existing;
}

function toPerson(person, currentId) {
  return {
    id: person._id,
    email: person.email,
    displayName: person.displayName,
    role: person.role,
    status: person.status,
    self: person._id === currentId,
  };
}

function displayNameFromEmail(email) {
  const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
  return (local || "Invitado").slice(0, 120);
}

function validateInvite(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return [{ field: "email", message: "El correo es obligatorio." }];
  }
  const errors = [];
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!email || !EMAIL_PATTERN.test(email) || email.length > 320) {
    errors.push({ field: "email", message: "Introduce un correo válido." });
  }
  if (!ROLES.includes(body.role)) {
    errors.push({ field: "role", message: "Elige un rol válido." });
  }
  if (!password || password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
    errors.push({ field: "password", message: "La contraseña inicial debe tener al menos 12 caracteres." });
  }
  return errors;
}

function emailTaken() {
  return new HttpError(409, "Correo en uso", "Ya existe una persona con ese correo.", "email_taken");
}

function userNotFound() {
  return new HttpError(404, "No encontrado", "No encontramos a esa persona.", "user_not_found");
}

function cannotRemoveSelf() {
  return new HttpError(409, "No permitido", "No puedes quitar tu propio acceso.", "cannot_remove_self");
}

function lastAdmin() {
  return new HttpError(409, "No permitido", "Tiene que quedar al menos un administrador activo.", "last_admin");
}
