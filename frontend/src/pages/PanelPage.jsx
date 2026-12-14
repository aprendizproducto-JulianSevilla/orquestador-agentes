/**
 * Home panel for the active project, the live counts, and recent audit events.
 * KPI numbers and agent rows come from GET /api/panel. They are not placeholders.
 * Nueva ejecución starts a scan of the active project when the person is an administrator.
 *
 * @returns {import("react").JSX.Element} The panel page.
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
