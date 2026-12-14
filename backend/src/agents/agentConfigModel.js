/**
 * Stored configuration for one agent role, or the project exclusion list.
 * The document id is ANALISTA, DESARROLLADOR, QA, or PROJECT.
 * Instructions and iteration limits are editable. Tokens are not stored here.
 *
 * @param {object} config Stored configuration.
 * @returns {object} The public agent fields.
 */
import mongoose from "mongoose";

const agentSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    model: { type: String },
    instructions: { type: String },
    tools: { type: [String], default: [] },
    accessLevel: { type: String },
    maxIterations: { type: Number },
    excludedPatterns: { type: [String], default: [] },
    updatedAt: { type: Date },
  },
  { collection: "agent_configs", versionKey: false },
);

export const AgentConfig = mongoose.models.AgentConfig || mongoose.model("AgentConfig", agentSchema);

export function toAgent(config) {
  return {
    role: config._id,
    model: config.model,
    instructions: config.instructions,
    tools: config.tools,
    accessLevel: config.accessLevel,
    maxIterations: config.maxIterations,
  };
}
