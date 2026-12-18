/**
 * Modal que crea una tarea del pipeline en el proyecto activo.
 * Los agentes participantes y el flag de aprobación se envían con el título y el objetivo.
 *
 * @param {{ project: object|null, onClose: Function, onCreated: Function }} props Proyecto activo y callbacks.
 * @returns {import("react").JSX.Element} El diálogo.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createTask } from "../api/tasks.js";
import { AGENT_LABELS } from "../agents/labels.js";

const ROLES = Object.keys(AGENT_LABELS);

export function NewTaskModal({ project, onClose, onCreated }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [agents, setAgents] = useState(ROLES);
  const [requireApproval, setRequireApproval] = useState(true);
  const [error, setError] = useState("");
  const create = useMutation({
    mutationFn: createTask,
    onSuccess: () => onCreated(),
    onError: (caught) => setError(caught.message),
  });

  function toggle(role) {
    setAgents((current) => (
      current.includes(role) ? current.filter((item) => item !== role) : [...current, role]
    ));
  }

  function onSubmit(event) {
    event.preventDefault();
    setError("");
    create.mutate({ title, description, agents, requireApproval });
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <form className="surface-card task-modal" role="dialog" aria-labelledby="new-task-title" onSubmit={onSubmit}>
        <h2 id="new-task-title">Nueva tarea</h2>
        {error ? <p role="alert">{error}</p> : null}
        <label htmlFor="task-title">Título</label>
        <input id="task-title" value={title} onChange={(event) => setTitle(event.target.value)} required />
        <label htmlFor="task-goal">Qué debe lograr</label>
        <textarea id="task-goal" value={description} onChange={(event) => setDescription(event.target.value)} required />
        <label htmlFor="task-project">Proyecto</label>
        <input id="task-project" value={project ? `${project.owner}/${project.name}` : "Sin proyecto"} readOnly />
        <fieldset className="agent-choices">
          <legend>Agentes que participan</legend>
          <div className="choice-row">
            {ROLES.map((role) => (
              <label key={role}>
                <input type="checkbox" checked={agents.includes(role)} onChange={() => toggle(role)} />
                {AGENT_LABELS[role]}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="approve-choice">
          <input type="checkbox" checked={requireApproval} onChange={(event) => setRequireApproval(event.target.checked)} />
          Pedir mi aprobación antes de aplicar cambios
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline-charcoal" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-charcoal" disabled={!project || create.isPending}>Crear tarea</button>
        </div>
      </form>
    </div>
  );
}
