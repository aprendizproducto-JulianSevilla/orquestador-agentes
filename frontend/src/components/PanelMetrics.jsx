/**
 * Cifras KPI y las tres tarjetas de estado de agentes.
 * Un score de QA o tiempo de ciclo ausente se muestra como guión, no como cero.
 *
 * @param {{ kpis: object, agents: Array<object> }} props Valores del resumen del panel.
 * @returns {import("react").JSX.Element} Filas de métricas.
 */
const BADGES = {
  ANALYST: "badge-analyst",
  DEVELOPER: "badge-developer",
  QA: "badge-qa",
};

export function PanelMetrics({ kpis, agents }) {
  const cards = [
    ["Ejecuciones activas", String(kpis.activeExecutions ?? 0)],
    ["Completadas hoy", String(kpis.completedToday ?? 0)],
    ["Aprobación QA", kpis.qaApproval == null ? "—" : `${kpis.qaApproval}%`],
    ["Ciclo medio", cycleLabel(kpis.meanCycleMinutes)],
  ];

  return (
    <>
      <div className="kpi-row">
        {cards.map(([label, value]) => (
          <article className="surface-card kpi-card" key={label}>
            <p className="kpi-label">{label}</p>
            <p className="kpi-value">{value}</p>
          </article>
        ))}
      </div>
      <div className="agent-row">
        {agents.map((agent) => (
          <article className="surface-card" key={agent.id}>
            <p className={`agent-badge ${BADGES[agent.id] || ""}`}>{agent.name}</p>
            <p>{agent.task}</p>
            <div
              className="meter"
              role="progressbar"
              aria-label={agent.name}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={agent.percent}
            >
              <span style={{ width: `${agent.percent}%` }} />
            </div>
            <p className="agent-meta">{agent.percent}% · cola {agent.queue}</p>
          </article>
        ))}
      </div>
    </>
  );
}

function cycleLabel(minutes) {
  if (minutes == null) {
    return "—";
  }
  if (minutes < 1) {
    return "< 1 min";
  }
  return `${minutes} min`;
}
