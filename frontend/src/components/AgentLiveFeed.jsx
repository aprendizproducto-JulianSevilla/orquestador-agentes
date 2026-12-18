/**
 * Registro de ejecución continuo desde la etapa del scan y el hilo.
 */
import { liveSteps } from "../chat/agentStages.js";

export function AgentLiveFeed({ scan, messages }) {
  const lines = liveSteps(scan, messages);
  return (
    <section className="agent-live-feed" aria-label="Historial de ejecución" aria-live="polite">
      <h2>Ejecución en vivo</h2>
      <ul>
        {lines.length === 0 ? <li>Esperando el siguiente paso del escaneo o del briefing.</li> : null}
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    </section>
  );
}