/**
 * Modelo Mongoose de un usuario invitado.
 * toCurrentUser devuelve el perfil de sesión y nunca el hash de contraseña.
 * @param {object} user Usuario almacenado.
 * @returns {object} id, email, nombre visible y role.
 */
import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    displayName: { type: String, required: true },
    passwordHash: { type: String, required: true },
    role: { type: String, required: true, enum: ["ADMIN", "MEMBER", "READONLY"] },
    status: { type: String, required: true, enum: ["INVITED", "ACTIVE", "DISABLED"] },
    githubId: { type: String },
    githubLogin: { type: String },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "users", versionKey: false },
);

userSchema.index({ githubId: 1 }, { unique: true, sparse: true });

export const User = mongoose.models.User || mongoose.model("User", userSchema);

export function toCurrentUser(user) {
  return {
    id: user._id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
  };
}
