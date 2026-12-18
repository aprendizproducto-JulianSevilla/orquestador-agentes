/**
 * Lista los hilos de chat del proyecto abierto.
 * La búsqueda filtra los títulos ya cargados. Crear y eliminar quedan en el componente padre.
 * El hilo activo usa la fila azul suave y la barra de acento.
 *
 * @param {object} props Sesiones y acciones que posee la página.
 * @returns {import("react").JSX.Element} Columna de sesiones.
 */
import { useState } from "react";

export function ChatSessionPanel({ sessions, activeId, onSelect, onCreate, onDelete, busy, compact = false }) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = sessions.filter((session) => `${session.title} ${session.id}`.toLowerCase().includes(needle));

  return (
    <aside className={compact ? "session-panel session-panel-compact" : "session-panel"} aria-label="Sesiones">
      <button type="button" className="btn btn-charcoal session-create" onClick={onCreate} disabled={busy}>
        + Nueva sesión
      </button>
      <input
        className="session-search"
        aria-label="Buscar sesión"
        placeholder="Buscar sesión..."
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="session-list">
        {visible.map((session) => (
          <li key={session.id} className={session.id === activeId ? "session-item active" : "session-item"}>
            <button type="button" className="session-open" onClick={() => onSelect(session.id)}>
              <strong className="session-title">{session.title}</strong>
              <small>{session.id}</small>
              <small>{formatWhen(session.updatedAt)}</small>
            </button>
            <button type="button" className="session-delete" aria-label={`Eliminar ${session.title}`} onClick={() => onDelete(session.id)}>
              <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
                <path d="M6 2h4l1 1h3v1H2V3h3l1-1zm-2 3h8l-1 9H5L4 5z" fill="currentColor" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {needle && visible.length === 0 ? <p>Ninguna sesión coincide.</p> : null}
      <p className="session-count">{sessions.length} sesiones guardadas</p>
    </aside>
  );
}

function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" });
}
