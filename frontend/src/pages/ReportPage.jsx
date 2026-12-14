import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import Modal from "react-bootstrap/Modal";
import Table from "react-bootstrap/Table";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { deleteProject, listProjects } from "../api/projects.js";
import { downloadReport, getReport, listScanHistory } from "../api/reports.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { canManageProjects } from "../auth/roles.js";

const STATUS_LABELS = {
  RUNNING: "En curso",
  COMPLETED: "Listo",
  FAILED: "Falló",
};

export function ReportPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = canManageProjects(user.role);
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [selectedId, setSelectedId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const project = projects.data?.find((item) => item.id === selectedId) ?? projects.data?.[0] ?? null;

  const remove = useMutation({
    mutationFn: deleteProject,
    onSuccess: (_result, id) => {
      setPendingDelete(null);
      setSelectedId((current) => (current === id ? null : current));
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  return (
    <div className="report-page">
      <h1>Informe</h1>
      {projects.isLoading ? <p>Cargando…</p> : null}
      {projects.isError ? <Alert variant="danger">No se pudieron cargar los proyectos.</Alert> : null}
      {projects.isSuccess && projects.data.length === 0 ? (
        <Card>
          <Card.Body>
            <p className="mb-0">Todavía no hay proyectos conectados.</p>
          </Card.Body>
        </Card>
      ) : null}
      {projects.data?.length ? (
        <div className="mb-4">
          {projects.data.map((item) => (
            <div key={item.id} className="d-flex justify-content-between align-items-center gap-2 mb-2">
              <Button
                type="button"
                variant={project?.id === item.id ? "primary" : "outline-primary"}
                onClick={() => setSelectedId(item.id)}
                aria-pressed={project?.id === item.id}
              >
                {item.owner}/{item.name}
              </Button>
              {canManage ? (
                <Button type="button" variant="outline-danger" onClick={() => setPendingDelete(item)}>
                  Eliminar
                </Button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
      {project ? <ProjectReport project={project} /> : null}
      <Modal show={pendingDelete !== null} onHide={() => setPendingDelete(null)} animation={false}>
        <Modal.Header closeButton>
          <Modal.Title>Eliminar proyecto</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          ¿Eliminar {pendingDelete ? `${pendingDelete.owner}/${pendingDelete.name}` : "este proyecto"}? También se borran sus escaneos, el historial del chat, la auditoría de calidad y las propuestas.
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setPendingDelete(null)}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={() => remove.mutate(pendingDelete.id)} disabled={remove.isPending}>
            Eliminar
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

function ProjectReport({ project }) {
  const report = useQuery({
    queryKey: ["report", project.id],
    queryFn: () => getReport(project.id),
  });
  const history = useQuery({
    queryKey: ["scans", project.id, "history"],
    queryFn: () => listScanHistory(project.id),
  });
  const [downloadError, setDownloadError] = useState("");

  async function save(format) {
    setDownloadError("");
    try {
      await downloadReport(project.id, format);
    } catch (error) {
      setDownloadError(error.message);
    }
  }

  const points = [...(history.data ?? [])].reverse().map((scan) => ({
    label: scanLabel(scan.startedAt),
    filesRead: scan.filesRead,
  }));

  return (
    <>
      <p>
        {project.owner}/{project.name}. Rama {project.branch}.
      </p>
      {report.isLoading ? <p>Cargando el informe…</p> : null}
      {report.isError ? <Alert variant="danger">No se pudo cargar el informe.</Alert> : null}
      {report.data ? (
        <>
          <h2>Avance general</h2>
          <Meter className="mb-4" label="Avance general" value={report.data.overallPercent} />
          <h2>Áreas</h2>
          {report.data.areas.map((area) => (
            <div key={area.id} className="mb-3">
              <p className="mb-2">
                {area.label} (peso {area.weightPercent} %)
              </p>
              <Meter label={area.label} value={area.percent} />
            </div>
          ))}
          <FactList title="Hecho" items={report.data.done} />
          <FactList title="Pendiente" items={report.data.pending} />
          <FactList title="Riesgos" items={report.data.risks} />
          {downloadError ? <Alert variant="danger">{downloadError}</Alert> : null}
          <div className="d-flex gap-2 mb-4">
            <Button type="button" variant="outline-primary" onClick={() => save("markdown")}>
              Descargar texto
            </Button>
            <Button type="button" variant="outline-primary" onClick={() => save("pdf")}>
              Descargar PDF
            </Button>
          </div>
        </>
      ) : null}
      <h2>Historial de escaneos</h2>
      {history.isLoading ? <p>Cargando el historial…</p> : null}
      {history.isError ? <Alert variant="danger">No se pudo cargar el historial.</Alert> : null}
      {history.data?.length === 0 ? <p>Todavía no hay escaneos.</p> : null}
      {points.length ? (
        <div className="report-chart mb-4" aria-label="Evolución de archivos leídos">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={points}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="filesRead" name="Archivos leídos" stroke="#1d4ed8" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      {history.data?.length ? (
        <Table responsive>
          <caption className="visually-hidden">Escaneos anteriores</caption>
          <thead>
            <tr>
              <th>Inicio</th>
              <th>Estado</th>
              <th>Avance</th>
              <th>Leídos</th>
              <th>Omitidos</th>
            </tr>
          </thead>
          <tbody>
            {history.data.map((scan) => (
              <tr key={scan.id}>
                <td>{scanLabel(scan.startedAt)}</td>
                <td>{STATUS_LABELS[scan.status] || scan.status}</td>
                <td>{scan.percent} %</td>
                <td>{scan.filesRead}</td>
                <td>{scan.filesSkipped}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : null}
    </>
  );
}

function Meter({ label, value, className = "" }) {
  return (
    <div
      className={`progress ${className}`.trim()}
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress-bar" style={{ width: `${value}%` }}>
        {value}%
      </div>
    </div>
  );
}

function FactList({ title, items }) {
  return (
    <section className="mb-4">
      <h2>{title}</h2>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function scanLabel(value) {
  if (!value) {
    return "";
  }
  return new Date(value).toLocaleString("es", { dateStyle: "short", timeStyle: "short" });
}
