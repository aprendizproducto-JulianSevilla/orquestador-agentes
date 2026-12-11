import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import Form from "react-bootstrap/Form";
import ProgressBar from "react-bootstrap/ProgressBar";
import { Link } from "react-router-dom";
import { listMessages, postMessage } from "../api/chat.js";
import { latestScan, listProjects, openScanEvents } from "../api/projects.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { canUseChat } from "../auth/roles.js";

const AGENTS = [
  { value: "ANALYST", label: "Analista" },
  { value: "DEVELOPER", label: "Desarrollador" },
  { value: "QA", label: "QA" },
];

export function ChatPage() {
  const { user } = useAuth();
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const project = projects.data?.[0] ?? null;

  return (
    <div className="chat-page">
      <h1>Chat</h1>
      {projects.isLoading ? <p>Cargando…</p> : null}
      {projects.isError ? <Alert variant="danger">No se pudieron cargar los proyectos.</Alert> : null}
      {projects.isSuccess && !project ? (
        <Card>
          <Card.Body>
            <p className="mb-2">Todavía no hay proyectos conectados.</p>
            <Link to="/proyectos">Ver proyectos</Link>
          </Card.Body>
        </Card>
      ) : null}
      {project ? <Conversation project={project} canWrite={canUseChat(user.role)} /> : null}
    </div>
  );
}

function Conversation({ project, canWrite }) {
  const queryClient = useQueryClient();
  const [agent, setAgent] = useState("ANALYST");
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(null);
  const [activeScanId, setActiveScanId] = useState(null);
  const latest = useQuery({
    queryKey: ["scans", project.id, "latest"],
    queryFn: () => latestScan(project.id),
  });
  const history = useQuery({
    queryKey: ["chat", project.id],
    queryFn: () => listMessages(project.id),
  });
  const scan = live ?? latest.data ?? null;
  const ready = scan?.status === "COMPLETED";

  useEffect(() => {
    if (latest.data?.status === "RUNNING") {
      setActiveScanId(latest.data.id);
    }
  }, [latest.data?.id, latest.data?.status]);

  useEffect(() => {
    if (!activeScanId || typeof EventSource === "undefined") {
      return undefined;
    }
    const close = openScanEvents(project.id, activeScanId, {
      onProgress: (payload) => setLive(normalizeScan(payload, project.id)),
      onCompleted: (payload) => {
        const next = normalizeScan(payload, project.id);
        setLive(next);
        queryClient.setQueryData(["scans", project.id, "latest"], next);
        setActiveScanId(null);
      },
      onFailed: (payload) => {
        const next = normalizeScan(payload, project.id);
        setLive(next);
        queryClient.setQueryData(["scans", project.id, "latest"], next);
        setActiveScanId(null);
      },
      onError: () => {},
    });
    return close;
  }, [activeScanId, project.id, queryClient]);

  const send = useMutation({
    mutationFn: () => postMessage(project.id, { agent, message: draft }),
    onSuccess: () => {
      setDraft("");
      queryClient.invalidateQueries({ queryKey: ["chat", project.id] });
    },
  });

  function submit(event) {
    event.preventDefault();
    if (!draft.trim() || send.isPending) {
      return;
    }
    send.mutate();
  }

  return (
    <>
      <p>
        {project.owner}/{project.name}
      </p>
      <ScanBar scan={scan} loading={latest.isLoading} />
      <Form.Group className="mb-3" controlId="chat-agent">
        <Form.Label>Agente</Form.Label>
        <Form.Select
          aria-label="Agente"
          value={agent}
          disabled={!canWrite || !ready}
          onChange={(event) => setAgent(event.target.value)}
        >
          {AGENTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Form.Select>
      </Form.Group>
      <div className="chat-log mb-3" aria-live="polite">
        {history.isLoading ? <p>Cargando mensajes…</p> : null}
        {history.isError ? <Alert variant="danger">No se pudo cargar el historial.</Alert> : null}
        {history.isSuccess && history.data.length === 0 ? <p>Todavía no hay mensajes.</p> : null}
        {history.data?.map((message) => (
          <article key={message.id} className="mb-3">
            <p className="mb-1">
              <strong>{message.role === "USER" ? "Tú" : agentLabel(message.agent)}</strong>
            </p>
            <p className="mb-1">{message.content}</p>
            {message.citations?.length ? (
              <p className="mb-0">
                {message.citations.map((citation) => (
                  <code key={`${citation.path}:${citation.line}`} className="me-2">
                    {citation.path}:{citation.line}
                  </code>
                ))}
              </p>
            ) : null}
          </article>
        ))}
      </div>
      {send.isError ? <Alert variant="danger">{send.error.message}</Alert> : null}
      {canWrite && ready ? (
        <Form onSubmit={submit}>
          <Form.Group className="mb-3" controlId="chat-message">
            <Form.Label>Mensaje</Form.Label>
            <Form.Control
              as="textarea"
              rows={3}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          </Form.Group>
          <Button type="submit" disabled={send.isPending || !draft.trim()}>
            Preguntar
          </Button>
        </Form>
      ) : null}
      {canWrite && !ready && !latest.isLoading ? (
        <p>El chat se habilita cuando el escaneo esté listo.</p>
      ) : null}
      {!canWrite ? <p>Solo un administrador o un miembro puede escribir en el chat.</p> : null}
    </>
  );
}

function ScanBar({ scan, loading }) {
  if (loading) {
    return <p>Cargando el escaneo…</p>;
  }
  if (!scan) {
    return <p>Todavía no se ha escaneado.</p>;
  }
  const failed = scan.status === "FAILED";
  const title = scan.status === "RUNNING" ? "Revisando" : scan.status === "COMPLETED" ? "Listo" : "El escaneo falló";
  return (
    <div className="mb-3">
      <p className="mb-2">{title}</p>
      <ProgressBar
        now={scan.percent ?? 0}
        label={`${scan.percent ?? 0}%`}
        animated={scan.status === "RUNNING"}
        variant={failed ? "danger" : scan.status === "COMPLETED" ? "success" : undefined}
        aria-label="Avance del escaneo"
      />
    </div>
  );
}

function agentLabel(agent) {
  return AGENTS.find((option) => option.value === agent)?.label || agent;
}

function normalizeScan(payload, projectId) {
  return {
    id: payload.id ?? payload.scanId,
    projectId: payload.projectId ?? projectId,
    status: payload.status,
    percent: payload.percent ?? 0,
    paths: payload.paths ?? [],
    errorCode: payload.errorCode ?? null,
  };
}
