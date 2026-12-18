/**
 * Panel de inicio con el proyecto activo, conteos en vivo y eventos recientes de auditoría.
 * Los KPI y filas de agentes vienen de GET /api/panel; no son marcadores de posición.
 * Nueva ejecución inicia un scan del proyecto activo cuando la persona es administrador.
 *
 * @returns {import("react").JSX.Element} Página del panel.
 */
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { loadPanel } from "../api/panel.js";
import { startScan } from "../api/projects.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { ActivityList } from "../components/ActivityList.jsx";
import { PanelMetrics } from "../components/PanelMetrics.jsx";

export function PanelPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const panel = useQuery({ queryKey: ["panel"], queryFn: loadPanel });
  const project = panel.data?.project ?? null;
  const start = useMutation({
    mutationFn: () => startScan(project.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["panel"] }),
  });
  const canStart = Boolean(project) && canManageProjects(user.role);

  return (
    <>
      <div className="page-header">
        <h1>Panel general</h1>
        <button type="button" className="btn btn-charcoal" disabled={!canStart || start.isPending} onClick={() => start.mutate()}>
          Nueva ejecución
        </button>
      </div>
      {start.isError ? <p role="alert">{start.error.message}</p> : null}
      {panel.isPending ? <p>Cargando…</p> : null}
      {panel.isError ? <p role="alert">{panel.error.message}</p> : null}
      {panel.data ? (
        <>
          <section className="surface-card" aria-labelledby="active-project">
            <h2 id="active-project">Proyecto activo</h2>
            {project ? (
              <>
                <p>{project.owner}/{project.name}</p>
                <p>Rama {project.branch}</p>
                <p>los 3 agentes leen este proyecto</p>
                <Link to="/informe">Cambiar en Informe</Link>
              </>
            ) : (
              <p>Todavía no hay proyectos conectados.</p>
            )}
          </section>
          <PanelMetrics kpis={panel.data.kpis} agents={panel.data.agents} />
          <ActivityList activity={panel.data.activity ?? []} />
        </>
      ) : null}
    </>
  );
}
