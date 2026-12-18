/**
 * Lista propuestas de cambio y permite que un miembro o administrador las decida.
 * Generar pide al servidor leer la última auditoría de calidad.
 * Aprobar y rechazar solo están disponibles mientras la propuesta está pendiente.
 * Aplicar solo después de la aprobación y nombra la rama de trabajo.
 * Quien solo lee puede ver la lista pero no modificarla.
 * @returns {import('react').JSX.Element} Página de desarrollo.
 * El diff se muestra como texto; la página no edita el parche.
 * Una auditoría vacía explica que primero debe ejecutarse calidad.
 * Los errores de generar, decidir y aplicar permanecen en la página.
 * Las etiquetas de estado son Pendiente, Aprobada, Rechazada y Aplicada.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Badge from "react-bootstrap/Badge";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import { applyProposal, decideProposal, generateProposals, listProposals } from "../api/proposals.js";
import { listProjects } from "../api/projects.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { canApproveChanges } from "../auth/roles.js";

const SEVERITY_LABELS = {
  HIGH: "Alta",
  MEDIUM: "Media",
  LOW: "Baja",
};

const SEVERITY_VARIANTS = {
  HIGH: "danger",
  MEDIUM: "warning",
  LOW: "info",
};

const STATUS_LABELS = {
  PENDING: "Pendiente",
  APPROVED: "Aprobada",
  REJECTED: "Rechazada",
  APPLIED: "Aplicada",
};

const STATUS_VARIANTS = {
  PENDING: "secondary",
  APPROVED: "primary",
  REJECTED: "danger",
  APPLIED: "success",
};

export function ProposalsPage() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [selectedId, setSelectedId] = useState(null);
  const project = projects.data?.find((item) => item.id === selectedId) ?? projects.data?.[0] ?? null;

  return (
    <div className="proposals-page">
      <h1>Desarrollo</h1>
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
      {project ? <ProposalDetail projectId={project.id} /> : null}
    </div>
  );
}

function ProposalDetail({ projectId }) {
  const { user } = useAuth();
  const canApprove = canApproveChanges(user.role);
  const queryClient = useQueryClient();
  const proposals = useQuery({
    queryKey: ["proposals", projectId],
    queryFn: () => listProposals(projectId),
  });
  const generate = useMutation({
    mutationFn: () => generateProposals(projectId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["proposals", projectId] }),
  });
  const decide = useMutation({
    mutationFn: ({ proposalId, status }) => decideProposal(projectId, proposalId, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["proposals", projectId] }),
  });
  const apply = useMutation({
    mutationFn: (proposalId) => applyProposal(projectId, proposalId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["proposals", projectId] }),
  });
  const busy = generate.isPending || decide.isPending || apply.isPending;

  return (
    <>
      <h2>Propuestas</h2>
      {canApprove ? (
        <Button type="button" className="mb-3" onClick={() => generate.mutate()} disabled={busy}>
          Generar propuestas
        </Button>
      ) : null}
      {generate.isError ? <Alert variant="danger">{generate.error.message}</Alert> : null}
      {decide.isError ? <Alert variant="danger">{decide.error.message}</Alert> : null}
      {apply.isError ? <Alert variant="danger">{apply.error.message}</Alert> : null}
      {proposals.isLoading ? <p>Cargando las propuestas…</p> : null}
      {proposals.isError ? <Alert variant="danger">No se pudieron cargar las propuestas.</Alert> : null}
      {proposals.data?.length === 0 ? <p>Todavía no hay propuestas.</p> : null}
      {proposals.data?.map((proposal) => (
        <Card key={proposal.id} className="mb-3">
          <Card.Body>
            <Card.Title as="h3">{proposal.title}</Card.Title>
            <p className="mb-2">
              <Badge bg={SEVERITY_VARIANTS[proposal.severity] || "secondary"}>
                {SEVERITY_LABELS[proposal.severity] || proposal.severity}
              </Badge>{" "}
              <Badge bg={STATUS_VARIANTS[proposal.status] || "secondary"}>
                {STATUS_LABELS[proposal.status] || proposal.status}
              </Badge>
            </p>
            <p className="mb-2">
              <code>{proposal.path}</code>
            </p>
            <p className="mb-2">Rama {proposal.workBranch}</p>
            <p>{proposal.description}</p>
            <pre className="proposal-diff" aria-label={`Cambio sugerido para ${proposal.path}`}>
              {proposal.patch}
            </pre>
            {canApprove && proposal.status === "PENDING" ? (
              <div className="d-flex gap-2">
                <Button
                  type="button"
                  onClick={() => decide.mutate({ proposalId: proposal.id, status: "APPROVED" })}
                  disabled={busy}
                >
                  Aprobar
                </Button>
                <Button
                  type="button"
                  variant="outline-danger"
                  onClick={() => decide.mutate({ proposalId: proposal.id, status: "REJECTED" })}
                  disabled={busy}
                >
                  Rechazar
                </Button>
              </div>
            ) : null}
            {canApprove && proposal.status === "APPROVED" ? (
              <Button type="button" onClick={() => apply.mutate(proposal.id)} disabled={busy}>
                Aplicar en rama segura
              </Button>
            ) : null}
          </Card.Body>
        </Card>
      ))}
    </>
  );
}
