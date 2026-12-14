/**
 * Chat with Analista, Desarrollador, or QA about the active project.
 * Without a project the composer stays disabled. A reply shows the cited paths.
 * The scan bar follows the live stream while a scan is running.
 *
 * @returns {import("react").JSX.Element} The chat page.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { listMessages, postMessage } from "../api/chat.js";
import { downloadReport } from "../api/reports.js";
import { latestScan, listProjects, openScanEvents, startScan } from "../api/projects.js";
import { AGENT_BADGES } from "../agents/labels.js";
import { canManageProjects, canUseChat } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { ChatScanPanel } from "../components/ChatScanPanel.jsx";
import { ConnectChoices } from "../components/ConnectChoices.jsx";

const AGENTS = [
  { value: "ANALYST", label: "Analista", badge: "ANALISTA" },
  { value: "DEVELOPER", label: "Desarrollador", badge: "DESARROLLADOR" },
  { value: "QA", label: "QA", badge: "QA" },
];

export function ChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const project = projects.data?.[0] ?? null;
  const [localNote, setLocalNote] = useState("");

  return (
    <div className="chat-page">
      <h1>Chat</h1>
      {localNote ? <p role="alert">{localNote}</p> : null}
      {projects.isPending ? <p>Cargando…</p> : null}
      {projects.isError ? <p role="alert">No se pudieron cargar los proyectos.</p> : null}
      {projects.isSuccess && !project ? (
        <>
          <ConnectChoices onGitHub={() => navigate("/informe")} onLocal={() => setLocalNote("En esta etapa solo se conectan repositorios de GitHub.")} />
          <form className="composer">
            <input aria-label="Pregunta sobre el código" placeholder="Conecta un proyecto para empezar" disabled />
            <button type="button" className="btn btn-charcoal" disabled>Enviar</button>
          </form>
        </>
      ) : null}
      {project ? <Conversation project={project} canWrite={canUseChat(user.role)} canScan={canManageProjects(user.role)} /> : null}
    </div>
  );
}

/**
 * Conversation column for one project.
 * The composer stays closed until a scan is completed, and a reader never posts.
 *
 * @param {{ project: object, canWrite: boolean, canScan: boolean }} props Project and permissions.
 * @returns {import("react").JSX.Element} The thread and the scan card.
 */
function Conversation({ project, canWrite, canScan }) {
  const queryClient = useQueryClient();
  const [agent, setAgent] = useState("ANALYST");
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(null);
  const [activeScanId, setActiveScanId] = useState(null);
  const latest = useQuery({ queryKey: ["scans", project.id, "latest"], queryFn: () => latestScan(project.id) });
  const history = useQuery({ queryKey: ["chat", project.id], queryFn: () => listMessages(project.id) });
  const scan = live ?? latest.data ?? null;
  const ready = scan?.status === "COMPLETED";
  const running = scan?.status === "RUNNING";

  useEffect(() => {
    if (latest.data?.status === "RUNNING") setActiveScanId(latest.data.id);
  }, [latest.data?.id, latest.data?.status]);

  useEffect(() => {
    if (!activeScanId || typeof EventSource === "undefined") return undefined;
    return openScanEvents(project.id, activeScanId, {
      onProgress: (payload) => setLive(normalizeScan(payload, project.id)),
      onCompleted: (payload) => finish(payload),
      onFailed: (payload) => finish(payload),
      onError: () => {},
    });
    function finish(payload) {
      const next = normalizeScan(payload, project.id);
      setLive(next);
      queryClient.setQueryData(["scans", project.id, "latest"], next);
      setActiveScanId(null);
    }
  }, [activeScanId, project.id, queryClient]);

  const send = useMutation({
    mutationFn: () => postMessage(project.id, { agent, message: draft }),
    onSuccess: () => {
      setDraft("");
      queryClient.invalidateQueries({ queryKey: ["chat", project.id] });
    },
  });
  const scanNow = useMutation({
    mutationFn: () => startScan(project.id),
    onSuccess: (created) => {
      setLive(created);
      setActiveScanId(created.id);
    },
  });

  return (
    <div className="chat-layout">
      <section>
        <div className="scan-status">
          <p>{running ? `Revisando ${project.owner}/${project.name}` : scan?.status === "COMPLETED" ? "Listo" : scan?.status === "FAILED" ? "El escaneo falló" : "Todavía no se ha escaneado."}</p>
          {scan ? <p>{scan.filesRead ?? 0} archivos leídos</p> : null}
          {scan ? <p>{scan.percent ?? 0}%</p> : null}
          <div className="meter" role="progressbar" aria-label="Avance del escaneo" aria-valuenow={scan?.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${scan?.percent ?? 0}%` }} />
          </div>
          <button type="button" className="btn btn-charcoal" disabled={!canScan || running || scanNow.isPending} onClick={() => scanNow.mutate()}>Escanear proyecto</button>
        </div>
        <div className="agent-pills" role="group" aria-label="Agente">
          {AGENTS.map((option) => (
            <button type="button" key={option.value} className={agent === option.value ? "btn btn-charcoal" : "btn btn-outline-charcoal"} disabled={!canWrite || !ready} onClick={() => setAgent(option.value)}>
              {option.label}
            </button>
          ))}
        </div>
        <div className="chat-log" aria-live="polite">
          {history.data?.length === 0 ? <p>Todavía no hay mensajes.</p> : null}
          {history.data?.map((message) => (
            <article key={message.id} className={message.role === "USER" ? "bubble bubble-user" : "bubble bubble-agent"}>
              {message.role === "USER" ? <p>Tú</p> : <span className={`agent-badge ${AGENT_BADGES[badgeFor(message.agent)]}`}>{agentLabel(message.agent)}</span>}
              <p>{message.content}</p>
              {message.citations?.map((citation) => (
                <code key={`${citation.path}:${citation.line}`}>{citation.path}:{citation.line}</code>
              ))}
            </article>
          ))}
        </div>
        {send.isError ? <p role="alert">{send.error.message}</p> : null}
        <form className="composer" onSubmit={(event) => { event.preventDefault(); if (draft.trim()) send.mutate(); }}>
          <input aria-label="Pregunta sobre el código" placeholder="Pregunta sobre el código" value={draft} disabled={!canWrite || !ready} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" className="btn btn-charcoal" disabled={!canWrite || !ready || send.isPending || !draft.trim()}>Enviar</button>
        </form>
        {canWrite && !ready && !latest.isPending ? <p>El chat se habilita cuando el escaneo esté listo.</p> : null}
        {!canWrite ? <p>Solo un administrador o un miembro puede escribir en el chat.</p> : null}
      </section>
      <ChatScanPanel project={project} scan={scan} canScan={canScan && !running} onScan={() => scanNow.mutate()} onDownload={() => downloadReport(project.id, "markdown")} />
    </div>
  );
}

function agentLabel(agent) {
  return AGENTS.find((option) => option.value === agent)?.label || agent;
}

function badgeFor(agent) {
  return AGENTS.find((option) => option.value === agent)?.badge || "QA";
}

function normalizeScan(payload, projectId) {
  return {
    id: payload.id ?? payload.scanId,
    projectId: payload.projectId ?? projectId,
    status: payload.status,
    percent: payload.percent ?? 0,
    filesRead: payload.filesRead ?? 0,
    filesSkipped: payload.filesSkipped ?? 0,
    paths: payload.paths ?? [],
    stage: payload.stage ?? "",
    errorCode: payload.errorCode ?? null,
    finishedAt: payload.finishedAt ?? null,
    linesRead: payload.linesRead,
  };
}
