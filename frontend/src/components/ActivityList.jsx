/**
 * Eventos recientes de auditoría y scan con tiempo relativo.
 * La lista está vacía hasta que el servidor haya guardado un evento.
 *
 * @param {{ activity: Array<{ id: string, at: string, label: string }> }} props Eventos del panel.
 * @returns {import("react").JSX.Element} Tarjeta de actividad.
 */
import { Link } from "react-router-dom";
import { relativeTime } from "../format/relativeTime.js";

export function ActivityList({ activity }) {
  return (
    <section className="surface-card" aria-labelledby="recent-activity">
      <div className="page-header">
        <h2 id="recent-activity">Actividad reciente</h2>
        <Link to="/registros">Ver todos los registros</Link>
      </div>
      {activity.length === 0 ? <p>Todavía no hay actividad.</p> : null}
      {activity.length > 0 ? (
        <ul className="activity-list">
          {activity.map((item) => (
            <li key={item.id}>
              <span>{item.label}</span>
              <time dateTime={item.at}>{relativeTime(item.at)}</time>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
