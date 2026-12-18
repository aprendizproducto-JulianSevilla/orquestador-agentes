/**
 * Estado del token de GitHub y patrones que el scan debe omitir.
 * Un token nuevo es solo escritura. Los patrones se agregan y quitan como chips y se guardan juntos.
 *
 * @param {{ project: object|null, patterns: string[], canSave: boolean, onSave: Function }} props Ajustes de acceso.
 * @returns {import("react").JSX.Element} Tarjeta de acceso.
 */
import { useState } from "react";

export function ProjectAccessCard({ project, patterns, canSave, onSave }) {
  const [items, setItems] = useState(patterns);
  const [draft, setDraft] = useState("");
  const [token, setToken] = useState("");

  function addPattern(event) {
    event.preventDefault();
    const next = draft.trim();
    if (!next || items.includes(next)) {
      return;
    }
    setItems([...items, next]);
    setDraft("");
  }

  return (
    <section className="surface-card" aria-labelledby="project-access">
      <h2 id="project-access">Acceso al proyecto</h2>
      <p>Token de acceso de GitHub</p>
      <p>{project?.tokenConfigured ? "Token configurado. No se muestra." : "Sin token."}</p>
      <label htmlFor="github-token">Nuevo token</label>
      <input id="github-token" type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} />
      <p>Excluir del escaneo</p>
      <div className="chip-row">
        {items.map((pattern) => (
          <button type="button" className="chip" key={pattern} onClick={() => setItems(items.filter((item) => item !== pattern))}>
            {pattern}
          </button>
        ))}
      </div>
      <form onSubmit={addPattern} className="pattern-add">
        <label htmlFor="new-pattern">Agregar patrón</label>
        <input id="new-pattern" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button type="submit" className="btn btn-outline-charcoal">Agregar</button>
      </form>
      <button
        type="button"
        className="btn btn-charcoal"
        disabled={!canSave}
        onClick={() => onSave({ excludedPatterns: items, token })}
      >
        Guardar cambios
      </button>
    </section>
  );
}
