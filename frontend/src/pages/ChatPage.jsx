/**
 * Chat como centro de mando para Coordinador, Analista, Dev y QA.
 * Quien puede escribir ve una columna de sesiones y otra con el hilo abierto.
 * Un mensaje fuente registra el proyecto y sigue el scan con un banner en vivo.
 * Al terminar el scan, la página pide las cuatro respuestas de rol en esa sesión.
 * La descarga PDF va en el banner de completado y sigue disponible desde Informe.
 * Quien solo lee ve el hilo y no puede enviar ni gestionar sesiones.
 * Limpiar chat elimina los mensajes de la sesión abierta y deja el proyecto.
 *
 * @returns {import("react").JSX.Element} Página de chat.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { clearChatHistory, commandChat, createSession, deleteSession, listMessages, listSessionMessages, listSessions, postMessage, requestBriefing } from "../api/chat.js";
import { construirReporte } from "../utils/informeEjecutivo.js";
import { descargarPdf } from "../utils/pdfInforme.js";
import { downloadReport } from "../api/reports.js";
import { latestScan, listProjects, openScanEvents, startScan } from "../api/projects.js";
import { canManageProjects, canUseChat } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { useRegisterChatWorkspace } from "../chat/ChatWorkspaceContext.jsx";
import { ChatDiagnosticsPanel } from "../components/ChatDiagnosticsPanel.jsx";
import { ChatColumn } from "./ChatColumn.jsx";
import { isSourceMessage, needsBriefing, normalizeScan } from "./chatView.js";

export function ChatPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canWrite = canUseChat(user?.role);
  const canScan = canManageProjects(user?.role);
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [chosenId, setChosenId] = useState(null);
  const [chosenSessionId, setChosenSessionId] = useState(null);
  const [agent, setAgent] = useState("COORDINATOR");
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(null);
  const [activeScanId, setActiveScanId] = useState(null);
  const briefingLock = useRef("");
  const project = (projects.data || []).find((item) => item.id === chosenId) || projects.data?.[0] || null;
  const latest = useQuery({
    queryKey: ["scans", project?.id, "latest"],
    queryFn: () => latestScan(project.id),
    enabled: Boolean(project?.id),
  });
  const sessions = useQuery({
    queryKey: ["sessions", project?.id],
    queryFn: () => listSessions(project.id),
    enabled: Boolean(project?.id && canWrite),
  });
  const active = (sessions.data || []).find((item) => item.id === chosenSessionId) || sessions.data?.[0] || null;
  const history = useQuery({
    queryKey: ["chat", project?.id, canWrite ? active?.id : "reader"],
    queryFn: () => (canWrite ? listSessionMessages(project.id, active.id) : listMessages(project.id)),
    enabled: Boolean(project?.id && (canWrite ? active?.id : true)),
  });
  const scan = live && live.projectId === project?.id ? live : latest.data ?? null;
  const running = scan?.status === "RUNNING";

  useEffect(() => {
    setChosenSessionId(null);
  }, [project?.id]);

  useEffect(() => {
    if (latest.data?.status === "RUNNING") {
      setActiveScanId(latest.data.id);
    }
  }, [latest.data?.id, latest.data?.status]);

  useEffect(() => {
    if (!project?.id || !activeScanId || typeof EventSource === "undefined") {
      return undefined;
    }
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
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      setActiveScanId(null);
    }
  }, [activeScanId, project?.id, queryClient]);

  useEffect(() => {
    if (!canWrite || !needsBriefing(history.data) || !project?.id || !active?.id || scan?.status !== "COMPLETED") {
      return;
    }
    if (briefingLock.current === active.id) {
      return;
    }
    briefingLock.current = active.id;
    requestBriefing(project.id, active.id).finally(() => {
      queryClient.invalidateQueries({ queryKey: ["chat", project.id, active.id] });
    });
  }, [active?.id, canWrite, history.data, project?.id, queryClient, scan?.status]);

  const send = useMutation({
    mutationFn: () => {
      const message = draft.trim();
      const sessionId = active?.id;
      if (project && !isSourceMessage(message)) {
        return postMessage(project.id, { agent, message, sessionId }).then((reply) => ({ reply, project, briefingPending: false }));
      }
      return commandChat({ agent, message, sessionId });
    },
    onSuccess: (result) => {
      setDraft("");
      const projectId = result.project?.id || project?.id;
      if (result.project?.id) {
        setChosenId(result.project.id);
      }
      if (projectId) {
        queryClient.invalidateQueries({ queryKey: ["projects"] });
        queryClient.invalidateQueries({ queryKey: ["sessions", projectId] });
        queryClient.invalidateQueries({ queryKey: ["chat", projectId] });
      }
      if (result.briefingPending && result.scan) {
        setLive(normalizeScan(result.scan, result.project.id));
        setActiveScanId(result.scan.id);
      }
    },
  });

  const scanNow = useMutation({
    mutationFn: () => startScan(project.id),
    onSuccess: (created) => {
      setLive(created);
      setActiveScanId(created.id);
      queryClient.invalidateQueries({ queryKey: ["sessions", project.id] });
    },
  });

  const clearChat = useMutation({
    mutationFn: () => clearChatHistory(project.id, active?.id),
    onSuccess: () => {
      queryClient.setQueryData(["chat", project.id, active?.id], []);
      queryClient.invalidateQueries({ queryKey: ["chat", project.id, active?.id] });
    },
  });

  const openSession = useMutation({
    mutationFn: () => createSession(project.id),
    onSuccess: (created) => {
      setChosenSessionId(created.id);
      queryClient.setQueryData(["sessions", project.id], (current) => [created, ...(current || []).filter((item) => item.id !== created.id)]);
      queryClient.invalidateQueries({ queryKey: ["sessions", project.id] });
    },
  });

  const removeSession = useMutation({
    mutationFn: (sessionId) => deleteSession(project.id, sessionId),
    onSuccess: (_empty, sessionId) => {
      setChosenSessionId((current) => (current === sessionId ? null : current));
      queryClient.setQueryData(["sessions", project.id], (current) => (current || []).filter((item) => item.id !== sessionId));
      queryClient.invalidateQueries({ queryKey: ["sessions", project.id] });
    },
  });

  const workspaceApi = useMemo(() => (
    project && canWrite ? {
      sessions: sessions.data || [],
      activeId: active?.id,
      busy: openSession.isPending,
      onSelect: setChosenSessionId,
      onCreate: () => openSession.mutate(),
      onDelete: (sessionId) => removeSession.mutate(sessionId),
    } : null
  ), [active?.id, canWrite, openSession.isPending, project, sessions.data]);
  useRegisterChatWorkspace(workspaceApi);

  const downloadPdf = () => descargarPdf(construirReporte({
    messages: history.data || [],
    sessionId: active?.id || user?.sessionId || null,
    projectName: `${project.owner}/${project.name}`,
  }));

  return (
    <div className="chat-page orchestrator-page">
      {projects.isError ? <p role="alert">No se pudieron cargar los proyectos.</p> : null}
      <div className={project ? "orchestrator-workspace" : ""}>
        <ChatColumn
          title={active ? `Chat — ${active.title}` : "Chat"}
          sessionLabel={active?.id || user?.sessionId || "Sesión activa"}
          canWrite={canWrite}
          messages={history.data}
          scan={scan}
          running={running}
          draft={draft}
          onDraft={setDraft}
          onSend={(event) => { event.preventDefault(); if (draft.trim() && canWrite) send.mutate(); }}
          sending={send.isPending}
          sendError={send.isError ? send.error.message : ""}
          clearError={clearChat.isError ? clearChat.error.message : ""}
          onClear={() => clearChat.mutate()}
          clearing={clearChat.isPending}
          onDownloadPdf={project && scan?.status === "COMPLETED" ? downloadPdf : null}
          project={project}
        />
        {project ? (
          <ChatDiagnosticsPanel
            project={project}
            scan={scan}
            messages={history.data}
            canScan={canScan}
            running={running}
            onScan={() => scanNow.mutate()}
            onDownloadMarkdown={() => downloadReport(project.id, "markdown")}
          />
        ) : null}
      </div>
    </div>
  );
}
