/**
 * Lee y guarda los tres roles de agente y las exclusiones de scan.
 * Los documentos ausentes usan los valores por defecto integrados. Un save escribe solo lo que cambió.
 * Un token de GitHub enviado aquí se sella en el proyecto activo y no se devuelve.
 * Solo un administrador puede guardar. Cualquier usuario con sesión puede leer.
 *
 * @param {object} deps Token cipher usado al almacenar un token nuevo.
 * @returns {object} read y save.
 */
import { recordAudit } from "../audit/auditService.js";
import { forbidden, HttpError, validationError } from "../errors.js";
import { Project } from "../projects/projectModel.js";
import { canManageProjects } from "../users/authorization.js";
import { AgentConfig, toAgent } from "./agentConfigModel.js";

const MODELS = ["Modelo de razonamiento", "Modelo de código", "Modelo de revisión"];
const ACCESS = ["Solo lectura", "Lectura y escritura (rama propia)", "Solo lectura + ejecutar pruebas"];

const DEFAULTS = [
  {
    role: "ANALISTA",
    model: "Modelo de razonamiento",
    instructions: "Lee el repositorio y registra hallazgos de calidad. No modifica archivos.",
    tools: ["Escanear repositorio", "Medir calidad"],
    accessLevel: "Solo lectura",
    maxIterations: 3,
  },
  {
    role: "DESARROLLADOR",
    model: "Modelo de código",
    instructions: "Prepara cambios en una rama que no es la principal. No escribe en main.",
    tools: ["Generar propuestas", "Publicar rama"],
    accessLevel: "Lectura y escritura (rama propia)",
    maxIterations: 3,
  },
  {
    role: "QA",
    model: "Modelo de revisión",
    instructions: "Revisa el resultado de la auditoría. No aplica cambios.",
    tools: ["Auditar calidad"],
    accessLevel: "Solo lectura + ejecutar pruebas",
    maxIterations: 3,
  },
];

const DEFAULT_PATTERNS = [".git", ".env", "node_modules", "coverage/", "*.key", "*.pem", "dist"];

export function createAgentService({ cipher }) {
  return {
    async read() {
      const [stored, projectDoc, project] = await Promise.all([
        AgentConfig.find({ _id: { $in: DEFAULTS.map((item) => item.role) } }),
        AgentConfig.findById("PROJECT"),
        Project.findOne().sort({ createdAt: -1 }),
      ]);
      const byRole = new Map(stored.map((item) => [item._id, item]));
      return {
        project: project ? publicProject(project) : null,
        excludedPatterns: projectDoc?.excludedPatterns?.length ? projectDoc.excludedPatterns : DEFAULT_PATTERNS,
        agents: DEFAULTS.map((item) => toAgent(byRole.get(item.role) || { ...item, _id: item.role })),
      };
    },

    async save(user, body, ipAddress) {
      if (!user || !canManageProjects(user.role)) {
        throw forbidden();
      }
      const errors = validate(body);
      if (errors.length > 0) {
        throw validationError(errors);
      }
      const now = new Date();
      for (const agent of body.agents || []) {
        await AgentConfig.findByIdAndUpdate(
          agent.role,
          {
            $set: {
              model: agent.model,
              instructions: agent.instructions.trim(),
              maxIterations: Number(agent.maxIterations),
              tools: defaultsFor(agent.role).tools,
              accessLevel: agent.accessLevel || defaultsFor(agent.role).accessLevel,
              updatedAt: now,
            },
          },
          { upsert: true },
        );
      }
      if (Array.isArray(body.excludedPatterns)) {
        await AgentConfig.findByIdAndUpdate(
          "PROJECT",
          { $set: { excludedPatterns: body.excludedPatterns, updatedAt: now } },
          { upsert: true },
        );
      }
      await storeToken(cipher, body.token, now);
      await recordAudit(user.id, "AGENT_CONFIG_UPDATED", "agent", "PROJECT", "config", ipAddress);
      return this.read();
    },
  };
}

async function storeToken(cipher, token, now) {
  if (typeof token !== "string" || !token.trim()) {
    return;
  }
  const project = await Project.findOne().sort({ createdAt: -1 });
  if (!project) {
    throw new HttpError(409, "Sin proyecto", "Conecta un proyecto antes de guardar un token.", "project_required");
  }
  const sealed = cipher.seal(project._id, token.trim());
  project.tokenIv = sealed.iv;
  project.tokenCiphertext = sealed.ciphertext;
  project.updatedAt = now;
  await project.save();
}

function publicProject(project) {
  return {
    id: project._id,
    owner: project.owner,
    name: project.name,
    branch: project.branch,
    tokenConfigured: Boolean(project.tokenCiphertext),
  };
}

function defaultsFor(role) {
  return DEFAULTS.find((item) => item.role === role);
}

function validate(body) {
  if (!body || typeof body !== "object") {
    return [{ field: "agents", message: "Falta la configuración." }];
  }
  const errors = [];
  for (const agent of body.agents || []) {
    if (!defaultsFor(agent?.role)) {
      errors.push({ field: "role", message: "El rol no es válido." });
      continue;
    }
    if (!MODELS.includes(agent.model)) {
      errors.push({ field: "model", message: "Elige un modelo de la lista." });
    }
    if (typeof agent.instructions !== "string" || !agent.instructions.trim() || agent.instructions.length > 2000) {
      errors.push({ field: "instructions", message: "Las instrucciones son obligatorias." });
    }
    const iterations = Number(agent.maxIterations);
    if (!Number.isInteger(iterations) || iterations < 1 || iterations > 10) {
      errors.push({ field: "maxIterations", message: "Las iteraciones van de 1 a 10." });
    }
    if (agent.accessLevel && !ACCESS.includes(agent.accessLevel)) {
      errors.push({ field: "accessLevel", message: "El acceso no es válido." });
    }
  }
  if (body.excludedPatterns && (!Array.isArray(body.excludedPatterns) || body.excludedPatterns.length > 40)) {
    errors.push({ field: "excludedPatterns", message: "Revisa los patrones a excluir." });
  }
  if (typeof body.token === "string" && body.token.length > 200) {
    errors.push({ field: "token", message: "El token es demasiado largo." });
  }
  return errors;
}
