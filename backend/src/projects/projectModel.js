/**
 * Mongoose model for a connected GitHub repository.
 * toProject tells the client whether a token exists and never returns the ciphertext.
 * @param {object} project Stored project.
 * @returns {object} Public project fields.
 */
import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    owner: { type: String, required: true },
    name: { type: String, required: true },
    repositoryUrl: { type: String, required: true },
    branch: { type: String, required: true },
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
