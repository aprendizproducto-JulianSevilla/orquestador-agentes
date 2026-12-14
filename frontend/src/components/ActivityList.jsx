/**
 * Recent audit and scan events with a relative time.
 * The list is empty until the server has stored an event.
 *
 * @param {{ activity: Array<{ id: string, at: string, label: string }> }} props Events from the panel.
 * @returns {import("react").JSX.Element} The activity card.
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
