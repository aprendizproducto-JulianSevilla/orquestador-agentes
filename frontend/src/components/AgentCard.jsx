/**
 * Un rol de agente: modelo, instrucciones, herramientas, acceso y límite de iteraciones.
 * Guardar cambios envía solo este rol. Las herramientas permanecen como chips almacenados.
 *
 * @param {{ agent: object, canSave: boolean, onSave: Function }} props Configuración del rol.
 * @returns {import("react").JSX.Element} Tarjeta del agente.
 */
import { useState } from "react";
import { AGENT_BADGES, agentLabel } from "../agents/labels.js";

const MODELS = ["Modelo de razonamiento", "Modelo de código", "Modelo de revisión"];
const ACCESS = ["Solo lectura", "Lectura y escritura (rama propia)", "Solo lectura + ejecutar pruebas"];

export function AgentCard({ agent, canSave, onSave }) {
  const [model, setModel] = useState(agent.model);
  const [instructions, setInstructions] = useState(agent.instructions);
  const [accessLevel, setAccessLevel] = useState(agent.accessLevel);
  const [maxIterations, setMaxIterations] = useState(agent.maxIterations);

  return (
    <section className="surface-card">
      <p className={`agent-badge ${AGENT_BADGES[agent.role] || ""}`}>{agentLabel(agent.role)}</p>
      <label htmlFor={`model-${agent.role}`}>Modelo</label>
      <select id={`model-${agent.role}`} value={model} onChange={(event) => setModel(event.target.value)}>
        {MODELS.map((item) => <option key={item}>{item}</option>)}
      </select>
      <label htmlFor={`instructions-${agent.role}`}>Instrucciones del rol</label>
      <textarea id={`instructions-${agent.role}`} value={instructions} onChange={(event) => setInstructions(event.target.value)} />
      <p>Herramientas</p>
      <div className="chip-row">
        {agent.tools.map((tool) => <span className="chip" key={tool}>{tool}</span>)}
      </div>
      <label htmlFor={`access-${agent.role}`}>Acceso al proyecto</label>
      <select id={`access-${agent.role}`} value={accessLevel} onChange={(event) => setAccessLevel(event.target.value)}>
        {ACCESS.map((item) => <option key={item}>{item}</option>)}
      </select>
      <label htmlFor={`iterations-${agent.role}`}>Máx. iteraciones</label>
      <input id={`iterations-${agent.role}`} type="number" min="1" max="10" value={maxIterations} onChange={(event) => setMaxIterations(event.target.value)} />
      <button
        type="button"
        className="btn btn-charcoal"
        disabled={!canSave}
        onClick={() => onSave({ role: agent.role, model, instructions, accessLevel, maxIterations: Number(maxIterations) })}
      >
        Guardar cambios
      </button>
    </section>
  );
}
