/**
 * Detalle de una tarea del pipeline: historial de traspasos y acciones de aprobación.
 * Aprobar, pedir cambios y rechazar llaman al endpoint de acción de la tarea.
 * La tarjeta de aprobación solo aparece cuando la tarea espera decisión.
 *
 * @param {{ task: object, canAct: boolean, onAct: Function, onClose: Function }} props Tarea seleccionada.
 * @returns {import("react").JSX.Element} Detalle en dos columnas.
 */
import { agentLabel, AGENT_BADGES } from "../agents/labels.js";
import { relativeTime } from "../format/relativeTime.js";

export function TaskDetailDrawer({ task, canAct, onAct, onClose }) {
  const summary = task.changesSummary || { files: 0, additions: 0, deletions: 0, qaPassed: 0, qaTotal: 0 };
  const waiting = task.requireApproval && task.status === "Pendiente aprobación" && !task.paused;

  return (
    <section className="task-detail" aria-labelledby="task-detail-title">
      <div className="page-header">
        <h2 id="task-detail-title">Detalle de tarea {task.code}</h2>
        <button type="button" className="btn btn-outline-charcoal" onClick={onClose}>Volver al tablero</button>
      </div>
      <div className="task-detail-grid">
        <div>
          <h3>Historial de traspasos</h3>
          <ol className="handoff-list">
            {task.handoffs.map((item, index) => (
              <li key={`${item.timestamp}-${index}`}>
                <span className={`agent-badge ${AGENT_BADGES[item.agent] || ""}`}>{agentLabel(item.agent)}</span>
                <p>{item.summary}</p>
                <time dateTime={item.timestamp}>{relativeTime(item.timestamp)}</time>
              </li>
            ))}
          </ol>
          {waiting ? (
            <section className="surface-card">
              <h3>Cambios pendientes de tu aprobación</h3>
              <p>{summary.files} archivos, +{summary.additions} −{summary.deletions}. Pruebas {summary.qaPassed} de {summary.qaTotal}.</p>
              <div className="modal-actions">
                <button type="button" className="btn btn-charcoal" disabled={!canAct} onClick={() => onAct("approve")}>Aprobar cambios</button>
                <button type="button" className="btn btn-outline-charcoal" disabled={!canAct} onClick={() => onAct("request_changes")}>Pedir ajustes</button>
                <button type="button" className="btn btn-outline-charcoal" disabled={!canAct} onClick={() => onAct("reject")}>Rechazar</button>
              </div>
              <p>Nada se aplica al proyecto sin tu aprobación.</p>
              {task.artifacts.length > 0 ? <p>Artefactos: {task.artifacts.join(", ")}</p> : null}
            </section>
          ) : null}
        </div>
        <aside className="surface-card">
          <p className="kpi-value">{task.code}</p>
          <p>{task.title}</p>
          <p>Estado: {task.paused ? "Pausada" : task.status}</p>
          <p>Iteración {task.iteration}</p>
          <p>Creador: {task.createdByName}</p>
          <p>Rama {task.branch}</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-outline-charcoal" disabled={!canAct} onClick={() => onAct("reassign")}>Reasignar</button>
            <button type="button" className="btn btn-outline-charcoal" disabled={!canAct} onClick={() => onAct("pause")}>{task.paused ? "Reanudar" : "Pausar"}</button>
          </div>
        </aside>
      </div>
    </section>
  );
}
