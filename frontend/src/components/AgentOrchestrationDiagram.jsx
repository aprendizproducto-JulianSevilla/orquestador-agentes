/**
 * Carriles visuales para Coordinador, Analista, Dev y QA.
 */
import { agentStages } from "../chat/agentStages.js";
import { AgentLaneIcon } from "./ShellIcons.jsx";

const STATUS_LABEL = { active: "EN PROGRESO", done: "COMPLETO - 100%", idle: "En espera" };

export function AgentOrchestrationDiagram({ scan, messages }) {
  const stages = agentStages(scan, messages);
  return (
    <section className="orchestration-diagram" aria-label="Orquestación multiagente">
      <ol className="orchestration-lanes">
        {stages.map((item) => (
          <li key={item.key} className={`orchestration-lane ${item.status}`}>
            <span className="orchestration-lane-icon"><AgentLaneIcon laneKey={item.key} /></span>
            <strong>{item.label}</strong>
            <span className="orchestration-badge">{STATUS_LABEL[item.status] || item.status}</span>
            <p>{item.detail}</p>
          </li>
        ))}
      </ol>
      <p className="orchestration-flow">Coordinador → Analista ∥ Dev → QA</p>
    </section>
  );
}