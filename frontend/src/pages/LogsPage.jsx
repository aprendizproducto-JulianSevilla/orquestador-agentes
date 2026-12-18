/**
 * Registro de auditoría con filtros de agente y nivel, búsqueda de texto y minutos por agente.
 * Eventos y barras provienen de GET /api/audit. Los minutos se estiman desde tiempos almacenados.
 *
 * @returns {import("react").JSX.Element} Página de registros.
 */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadAudit } from "../api/audit.js";
import { AGENT_BADGES, agentLabel } from "../agents/labels.js";
import { relativeTime } from "../format/relativeTime.js";

const AGENTS = [
  ["TODOS", "Todos"],
  ["ANALISTA", "Analista"],
  ["DESARROLLADOR", "Desarrollador"],
  ["QA", "QA"],
];

const LEVELS = [
  ["TODOS", "Todos los niveles"],
  ["ERROR", "Error"],
  ["AVISO", "Aviso"],
  ["INFO", "Info"],
];

const LEVEL_CLASS = { ERROR: "badge-error", AVISO: "badge-warn", INFO: "badge-info" };

export function LogsPage() {
  const [agent, setAgent] = useState("TODOS");
  const [level, setLevel] = useState("TODOS");
  const [q, setQ] = useState("");
  const log = useQuery({
    queryKey: ["audit", agent, level, q],
    queryFn: () => loadAudit({ agent, level, q }),
  });
  const times = log.data?.timeByAgent || { ANALISTA: 0, DESARROLLADOR: 0, QA: 0 };
  const maxMinutes = Math.max(times.ANALISTA, times.DESARROLLADOR, times.QA, 1);

  return (
    <>
      <h1>Registros y métricas</h1>
      <div className="log-filters">
        <div className="log-agent-filters">
          {AGENTS.map(([value, label]) => (
            <button type="button" key={value} className={agent === value ? "btn btn-charcoal" : "btn btn-outline-charcoal"} onClick={() => setAgent(value)}>
              {label}
            </button>
          ))}
        </div>
        <div className="log-level-row">
          <label className="visually-hidden" htmlFor="log-search">Buscar en los registros</label>
          <input id="log-search" placeholder="Buscar en los registros" value={q} onChange={(event) => setQ(event.target.value)} />
          <div className="log-level-group">
            {LEVELS.map(([value, label]) => (
              <button type="button" key={value} className={level === value ? "btn btn-charcoal" : "btn btn-outline-charcoal"} onClick={() => setLevel(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {log.isError ? <p role="alert">{log.error.message}</p> : null}
      <div className="log-layout">
        <section className="surface-card" aria-labelledby="live-events">
          <h2 id="live-events">Eventos en vivo</h2>
          {(log.data?.events || []).length === 0 ? <p>Todavía no hay registros.</p> : null}
          <ul className="log-events">
            {(log.data?.events || []).map((event) => (
              <li key={event.id}>
                <time dateTime={event.at}>{relativeTime(event.at)}</time>
                {event.agent ? <span className={`agent-badge ${AGENT_BADGES[event.agent]}`}>{agentLabel(event.agent)}</span> : <span>Usuario</span>}
                <span className={`agent-badge ${LEVEL_CLASS[event.level]}`}>{event.level === "ERROR" ? "Error" : event.level === "AVISO" ? "Aviso" : "Info"}</span>
                <span>{event.label}{event.detail ? ` · ${event.detail}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className="surface-card" aria-labelledby="agent-time">
          <h2 id="agent-time">Tiempo por agente</h2>
          {AGENTS.filter(([value]) => value !== "TODOS").map(([value, label]) => (
            <div key={value}>
              <p>{label}</p>
              <div className={`meter meter-${value.toLowerCase()}`} aria-hidden="true">
                <span style={{ width: `${(times[value] / maxMinutes) * 100}%` }} />
              </div>
              <p>{times[value]} min</p>
            </div>
          ))}
        </section>
      </div>
    </>
  );
}
