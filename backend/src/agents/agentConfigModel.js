/**
 * Configuración almacenada de un rol de agente o la lista de exclusiones del proyecto.
 * El id del documento es ANALISTA, DESARROLLADOR, QA o PROJECT.
 * Las instrucciones y los límites de iteración son editables. Aquí no se guardan tokens.
 *
 * @param {object} config Configuración almacenada.
 * @returns {object} Campos públicos del agente.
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
