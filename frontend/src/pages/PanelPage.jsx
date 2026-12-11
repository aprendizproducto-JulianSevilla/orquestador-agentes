import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { latestScan, listProjects } from "../api/projects.js";
import { roleLabel } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";

export function PanelPage() {
  const { user } = useAuth();
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const newest = projects.data?.[0];
  const scan = useQuery({
    queryKey: ["scans", newest?.id, "latest"],
    queryFn: () => latestScan(newest.id),
    enabled: Boolean(newest),
  });

  return (
    <>
      <h1>Panel general</h1>
      <p>
        Hola, {user.displayName}. Tu rol es {roleLabel(user.role)}.
      </p>
      <section className="panel-card" aria-labelledby="active-project">
        <h2 id="active-project">Proyecto activo</h2>
        {projects.isPending ? <p>Cargando…</p> : null}
        {projects.isError ? <p>{projects.error.message}</p> : null}
        {projects.data && !newest ? <p>Todavía no hay proyectos conectados.</p> : null}
        {newest ? (
          <>
            <p>
              {newest.owner}/{newest.name}
            </p>
            <p>Rama {newest.branch}</p>
            <p>{describeScan(scan.data, scan.isPending)}</p>
            <Link to="/proyectos">Ver proyectos</Link>
          </>
        ) : null}
      </section>
    </>
  );
}

function describeScan(scan, pending) {
  if (pending) {
    return "Cargando el escaneo…";
  }
  if (!scan) {
    return "Todavía no se ha escaneado.";
  }
  if (scan.status === "RUNNING") {
    return `Escaneo en curso (${scan.percent}%).`;
  }
  if (scan.status === "COMPLETED") {
    return `Último escaneo completado. ${scan.filesRead} archivos leídos.`;
  }
  if (scan.status === "FAILED") {
    return "El último escaneo falló.";
  }
  return "Todavía no se ha escaneado.";
}
