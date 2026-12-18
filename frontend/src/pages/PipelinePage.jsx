/**
 * Tablero kanban de las tareas del proyecto activo.
 * Las columnas son Análisis, Desarrollo, QA y Completado.
 * Al abrir una tarjeta se ve el detalle. Nueva tarea crea una tarea en Análisis.
 *
 * @returns {import("react").JSX.Element} Página del pipeline.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { agentLabel, AGENT_BADGES } from "../agents/labels.js";
import { actOnTask, loadTasks } from "../api/tasks.js";
import { canApproveChanges } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { NewTaskModal } from "../components/NewTaskModal.jsx";
import { TaskDetailDrawer } from "../components/TaskDetailDrawer.jsx";

const COLUMNS = [
  ["ANALISIS", "Análisis"],
  ["DESARROLLO", "Desarrollo"],
  ["QA", "QA"],
  ["COMPLETADO", "Completado"],
];

export function PipelinePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const board = useQuery({ queryKey: ["tasks"], queryFn: loadTasks });
  const [selectedId, setSelectedId] = useState(null);
  const [creating, setCreating] = useState(false);
  const tasks = board.data?.tasks ?? [];
  const selected = tasks.find((task) => task.id === selectedId) || null;
  const canAct = canApproveChanges(user.role);
  const act = useMutation({
    mutationFn: ({ id, action }) => actOnTask(id, action),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tasks"] }),
  });

  function refresh() {
    setCreating(false);
    queryClient.invalidateQueries({ queryKey: ["tasks"] });
  }

  return (
    <>
      <h1>Pipeline</h1>
      {board.isError ? <p role="alert">{board.error.message}</p> : null}
      {act.isError ? <p role="alert">{act.error.message}</p> : null}
      {selected ? (
        <TaskDetailDrawer
          task={selected}
          canAct={canAct && !act.isPending}
          onAct={(action) => act.mutate({ id: selected.id, action })}
          onClose={() => setSelectedId(null)}
        />
      ) : (
        <div className="kanban">
          {COLUMNS.map(([stage, label]) => {
            const column = tasks.filter((task) => task.stage === stage);
            return (
              <section className="surface-card" key={stage} aria-labelledby={`col-${stage}`}>
                <h2 id={`col-${stage}`}>{label} <span className="column-count">{column.length}</span></h2>
                {column.map((task) => (
                  <button type="button" className="task-card" key={task.id} onClick={() => setSelectedId(task.id)}>
                    <span>{task.code}</span>
                    <span>{task.title}</span>
                    <TaskBadge task={task} />
                  </button>
                ))}
              </section>
            );
          })}
        </div>
      )}
      <button type="button" className="btn btn-charcoal task-create" onClick={() => setCreating(true)} disabled={!canAct}>
        + Nueva tarea
      </button>
      {creating ? (
        <NewTaskModal project={board.data?.project ?? null} onClose={() => setCreating(false)} onCreated={refresh} />
      ) : null}
    </>
  );
}

function TaskBadge({ task }) {
  if (task.stage === "COMPLETADO" && task.status === "Aprobada") {
    return <span className="agent-badge badge-approved">Aprobada</span>;
  }
  return <span className={`agent-badge ${AGENT_BADGES[task.assignee] || ""}`}>{agentLabel(task.assignee)}</span>;
}
