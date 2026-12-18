/**
 * Vista de calidad del proyecto más reciente.
 * La letra sale del score almacenado. La cobertura cuenta archivos fuente indexados con prueba asociada.
 * Las vulnerabilidades son hallazgos de configuración expuesta. La deuda usa los minutos del helper de métricas.
 *
 * @returns {import("react").JSX.Element} Página de calidad.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listProjects, latestScan, startScan } from "../api/projects.js";
import { getQuality } from "../api/quality.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { coverageFromPaths, debtLabel, duplicatePercent, letterGrade, severityCounts } from "../quality/metrics.js";

const BARS = ["Crítica", "Alta", "Media", "Baja"];
const BADGES = { HIGH: "Crítica", MEDIUM: "Media", LOW: "Baja" };

export function QualityPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const project = projects.data?.[0] ?? null;
  const audit = useQuery({
    queryKey: ["quality", project?.id],
    queryFn: () => getQuality(project.id),
    enabled: Boolean(project),
  });
  const scan = useQuery({
    queryKey: ["scans", project?.id, "latest"],
    queryFn: () => latestScan(project.id),
    enabled: Boolean(audit.data),
  });
  const again = useMutation({
    mutationFn: () => startScan(project.id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["scans", project.id] }),
  });
  const findings = audit.data?.findings ?? [];
  const counts = severityCounts(findings);
  const coverage = coverageFromPaths(scan.data?.paths || []);
  const canScan = canManageProjects(user.role);

  return (
    <div>
      <div className="page-heading">
        <h1>Calidad del código</h1>
        <button type="button" className="btn btn-charcoal" disabled={!canScan || !project || again.isPending} onClick={() => again.mutate()}>Volver a analizar</button>
      </div>
      {projects.isSuccess && !project ? <p>Todavía no hay proyectos conectados.</p> : null}
      {audit.data === null ? <p>Todavía no hay una auditoría de calidad.</p> : null}
      {audit.data ? (
        <>
          <div className="kpi-row">
            <article className="surface-card">
              <h2>Calificación general</h2>
              <p className="kpi-value">{letterGrade(audit.data.score)}</p>
              <p>{audit.data.score} de 100</p>
              <p>De A (mejor) a E</p>
              <p>{project.owner}/{project.name}</p>
            </article>
            <article className="surface-card">
              <h2>Cobertura de pruebas</h2>
              <p className="kpi-value">{scan.data ? `${coverage.percent}%` : "—"}</p>
              <p>Meta: 80%</p>
            </article>
            <article className="surface-card">
              <h2>Pruebas que pasan</h2>
              <p className="kpi-value">{scan.data ? coverage.passing : "—"}</p>
              <p>Archivos con prueba correspondiente</p>
            </article>
            <article className="surface-card">
              <h2>Vulnerabilidades</h2>
              <p className="kpi-value">{counts.Crítica}</p>
            </article>
          </div>
          <div className="quality-split">
            <section className="surface-card">
              <h2>Problemas por gravedad</h2>
              {BARS.map((name) => (
                <div key={name}>
                  <h3>{name}</h3>
                  <p>{counts[name]}</p>
                  <div className="meter" aria-hidden="true"><span style={{ width: `${barWidth(counts[name], findings.length)}%` }} /></div>
                </div>
              ))}
            </section>
            <section className="surface-card">
              <h2>Archivos con más problemas</h2>
              {findings.map((finding) => (
                <article key={`${finding.path}:${finding.kind}`}>
                  <p>{finding.path}</p>
                  <span className="agent-badge">{BADGES[finding.severity] || finding.severity}</span>
                  <p>{finding.detail}</p>
                </article>
              ))}
            </section>
          </div>
          <div className="metric-pair">
            <article className="surface-card">
              <h2>Código duplicado</h2>
              <p className="kpi-value">{duplicatePercent(findings, scan.data?.filesRead || 0)}%</p>
            </article>
            <article className="surface-card">
              <h2>Deuda técnica</h2>
              <p className="kpi-value">{debtLabel(findings)}</p>
            </article>
          </div>
        </>
      ) : null}
    </div>
  );
}

function barWidth(count, total) {
  if (!total) return 0;
  return Math.round((count * 100) / total);
}
