import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import { listProjects } from "../api/projects.js";
import { getQuality } from "../api/quality.js";

const SEVERITIES = [
  { id: "HIGH", title: "Alta" },
  { id: "MEDIUM", title: "Media" },
  { id: "LOW", title: "Baja" },
];

export function QualityPage() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [selectedId, setSelectedId] = useState(null);
  const project = projects.data?.find((item) => item.id === selectedId) ?? projects.data?.[0] ?? null;

  return (
    <div className="quality-page">
      <h1>Calidad</h1>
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
            <Button
              key={item.id}
              type="button"
              className="me-2 mb-2"
              variant={project?.id === item.id ? "primary" : "outline-primary"}
              onClick={() => setSelectedId(item.id)}
              aria-pressed={project?.id === item.id}
            >
              {item.owner}/{item.name}
            </Button>
          ))}
        </div>
      ) : null}
      {project ? <QualityDetail projectId={project.id} /> : null}
    </div>
  );
}

function QualityDetail({ projectId }) {
  const quality = useQuery({
    queryKey: ["quality", projectId],
    queryFn: () => getQuality(projectId),
  });

  if (quality.isLoading) {
    return <p>Cargando la auditoría…</p>;
  }
  if (quality.isError) {
    return <Alert variant="danger">No se pudo cargar la auditoría.</Alert>;
  }
  if (!quality.data) {
    return <p>Todavía no hay una auditoría de calidad.</p>;
  }

  return (
    <>
      <h2>Puntuación</h2>
      <p>{quality.data.score} de 100</p>
      <div
        className="progress mb-4"
        role="progressbar"
        aria-label="Calidad"
        aria-valuenow={quality.data.score}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="progress-bar" style={{ width: `${quality.data.score}%` }}>
          {quality.data.score}%
        </div>
      </div>
      {SEVERITIES.map((severity) => {
        const findings = quality.data.findings.filter((finding) => finding.severity === severity.id);
        return (
          <section key={severity.id} className="mb-4">
            <h2>{severity.title}</h2>
            {findings.length === 0 ? <p>No hay hallazgos de severidad {severity.title.toLowerCase()}.</p> : null}
            {findings.length ? (
              <ul>
                {findings.map((finding) => (
                  <li key={`${finding.path}:${finding.kind}`}>
                    <code>{finding.path}</code> {finding.detail}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        );
      })}
    </>
  );
}
