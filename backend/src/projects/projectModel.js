/**
 * Modelo Mongoose de un repositorio GitHub conectado.
 * toProject indica al cliente si existe un token y nunca devuelve el ciphertext.
 * @param {object} project Proyecto almacenado.
 * @returns {object} Campos públicos del proyecto.
 */
import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    owner: { type: String, required: true },
    name: { type: String, required: true },
    repositoryUrl: { type: String, required: true },
    branch: { type: String, default: "" },
    tokenIv: { type: String },
    tokenCiphertext: { type: String },
    createdBy: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "projects", versionKey: false },
);

export const Project = mongoose.models.Project || mongoose.model("Project", projectSchema);

export function toProject(project) {
  return {
    id: project._id,
    owner: project.owner,
    name: project.name,
    repositoryUrl: project.repositoryUrl,
    branch: project.branch,
    tokenConfigured: Boolean(project.tokenCiphertext),
    createdAt: project.createdAt.toISOString(),
  };
}
