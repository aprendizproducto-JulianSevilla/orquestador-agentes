/**
 * Informe del proyecto: repositorios conectados, progreso ponderado y scans anteriores.
 * Una lista vacía ofrece GitHub o carpeta local; en esta etapa solo se conecta GitHub.
 * Al eliminar un proyecto se pide confirmación en línea antes de enviar la petición.
 *
 * @returns {import("react").JSX.Element} Página del informe.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteProject, listProjects } from "../api/projects.js";
import { downloadReport, getReport, listScanHistory } from "../api/reports.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { AddProjectModal } from "../components/AddProjectModal.jsx";
import { ConnectChoices } from "../components/ConnectChoices.jsx";
import { ReportHistory } from "../components/ReportHistory.jsx";
import { letterGrade } from "../quality/metrics.js";
import { relativeTime } from "../format/relativeTime.js";

export function ReportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [selectedId, setSelectedId] = useState(null);
  const [adding, setAdding] = useState(false);
  const [confirmId, setConfirmId] = useState(null);
  const [notice, setNotice] = useState("");
  const list = projects.data ?? [];
  const selected = list.find((item) => item.id === selectedId) || list[0] || null;
  const report = useQuery({
    queryKey: ["report", selected?.id],
    queryFn: () => getReport(selected.id),
    enabled: Boolean(selected),
  });
  const scans = useQuery({
    queryKey: ["scans", selected?.id, "history"],
    queryFn: () => listScanHistory(selected.id),
    enabled: Boolean(selected),
  });
  const remove = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      setConfirmId(null);
      setSelectedId(null);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
  const canManage = canManageProjects(user.role);
  const qa = report.data?.areas?.find((area) => area.id === "QA");
  const scored = report.data?.done?.some((item) => item.startsWith("Puntuación de calidad")) ?? false;

  return (
    <div>
      <h1>Informe</h1>
      {notice ? <p role="alert">{notice}</p> : null}
      {projects.isError ? <p role="alert">No se pudieron cargar los proyectos.</p> : null}
      <section>
        <div className="page-heading">
          <h2>Proyectos conectados</h2>
          {canManage ? <button type="button" className="btn btn-charcoal" onClick={() => setAdding(true)}>+ Agregar proyecto</button> : null}
        </div>
        {projects.isSuccess && list.length === 0 ? (
          <ConnectChoices onGitHub={() => setAdding(true)} onLocal={() => setNotice("En esta etapa solo se conectan repositorios de GitHub.")} />
        ) : null}
        {list.map((project) => (
          <article className="surface-card project-row" key={project.id}>
            <p>Repositorio de GitHub</p>
            <h3>{project.owner}/{project.name}</h3>
            <p>{selected?.id === project.id && report.data ? `${report.data.overallPercent}%` : "—"}</p>
            <p>Rama {project.branch}</p>
            <p>{scans.data?.[0] && selected?.id === project.id ? `Último escaneo: ${relativeTime(scans.data[0].finishedAt || scans.data[0].startedAt)}` : "Sin escaneo"}</p>
            <button type="button" className="btn btn-outline-charcoal" onClick={() => setSelectedId(project.id)}>
              {selected?.id === project.id ? "Viendo" : "Ver informe"}
            </button>
            {canManage && confirmId !== project.id ? <button type="button" className="btn btn-outline-charcoal" onClick={() => setConfirmId(project.id)}>Eliminar</button> : null}
            {confirmId === project.id ? (
              <div>
                <p>¿Quitar proyecto del orquestador? También se borran los escaneos, el historial del chat y la auditoría de calidad.</p>
                <button type="button" className="btn btn-charcoal" onClick={() => remove.mutate(project.id)}>Sí, quitar</button>
                <button type="button" className="btn btn-outline-charcoal" onClick={() => setConfirmId(null)}>Cancelar</button>
              </div>
            ) : null}
          </article>
        ))}
      </section>
      {report.data ? (
        <ReportBody
          report={report.data}
          scans={scans.data ?? []}
          grade={scored && qa ? letterGrade(qa.percent) : "—"}
          onDownload={(format) => downloadReport(selected.id, format)}
        />
      ) : null}
      {adding ? <AddProjectModal onClose={() => setAdding(false)} onCreated={() => { setAdding(false); queryClient.invalidateQueries({ queryKey: ["projects"] }); }} /> : null}
    </div>
  );
}

/**
 * Progreso ponderado, las tres columnas de hechos y el historial de scans.
 * Los puntos son el porcentaje del área por su peso, dividido entre 100.
 *
 * @param {{ report: object, scans: object[], grade: string, onDownload: (format: string) => void }} props Payload del informe.
 * @returns {import("react").JSX.Element} Detalle.
 */
function ReportBody({ report, scans, grade, onDownload }) {
  const total = report.areas.reduce((sum, area) => sum + Math.floor((area.percent * area.weightPercent) / 100), 0);
  return (
    <section>
      <div className="page-heading">
        <h2>{report.owner}/{report.name}</h2>
        <div>
          <button type="button" className="btn btn-outline-charcoal" onClick={() => onDownload("pdf")}>Descargar PDF</button>
          <button type="button" className="btn btn-outline-charcoal" onClick={() => onDownload("markdown")}>Descargar texto</button>
        </div>
      </div>
      <p className="kpi-value">{report.overallPercent}% del proyecto completado</p>
      <div className="meter" role="progressbar" aria-label="Avance general" aria-valuenow={report.overallPercent} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${report.overallPercent}%` }} />
      </div>
      <div className="surface-card">
        <h3>Cómo se calcula</h3>
        {report.areas.map((area) => (
          <div key={area.id}>
            <p>{area.label} (peso {area.weightPercent} %)</p>
            <p>{area.label} × peso {area.weightPercent}% = {Math.floor((area.percent * area.weightPercent) / 100)} pts</p>
          </div>
        ))}
        <p>Total {total}</p>
      </div>
      {report.areas.map((area) => (
        <div key={area.id}>
          <p>{area.label}</p>
          <div className="meter" role="progressbar" aria-label={area.label} aria-valuenow={area.percent} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${area.percent}%` }} />
          </div>
        </div>
      ))}
      <div className="report-columns">
        <Fact title="Lo que está hecho" items={report.done} />
        <Fact title="Lo que falta" items={report.pending} />
        <Fact title="Riesgos" items={report.risks} />
      </div>
      <ReportHistory scans={scans} branch={report.branch} grade={grade} />
    </section>
  );
}

function Fact({ title, items }) {
  return (
    <section className="surface-card">
      <h3>{title}</h3>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}
