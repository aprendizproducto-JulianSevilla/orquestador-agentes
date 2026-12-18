/**
 * Columna central: cabecera ejecutiva fija, hilo con scroll y compositor anclado.
 * Se quitaron las pastillas de enfoque de agente; las tarjetas de orquestación representan los cuatro roles.
 */
import { AgentLiveFeed } from "../components/AgentLiveFeed.jsx";
import { AgentOrchestrationDiagram } from "../components/AgentOrchestrationDiagram.jsx";
import { ChatExecutiveHeader } from "../components/ChatExecutiveHeader.jsx";
import { ChatThread } from "./ChatThread.jsx";
import { readyText, stageText } from "./chatView.js";

export function ChatColumn({
  title, sessionLabel, canWrite, messages, scan, running, draft, onDraft,
  onSend, sending, sendError, clearError, onClear, clearing, onDownloadPdf, project,
}) {
  const completed = scan?.status === "COMPLETED" && !running;
  return (
    <section className="chat-column">
      <div className="chat-sticky-header">
        <ChatExecutiveHeader
        project={project}
        scan={scan}
        messages={messages}
          sessionLabel={sessionLabel}
          canWrite={canWrite}
          onDownloadPdf={onDownloadPdf}
          onClear={onClear}
          clearing={clearing}
          showClear={messages?.length > 0}
        />
      </div>
      <div className="chat-column-scroll thin-scrollbar">
        {title && project ? <p className="chat-session-title">{title}</p> : null}
        {clearError ? <p role="alert">{clearError}</p> : null}
        {project ? <AgentOrchestrationDiagram scan={scan} messages={messages} /> : null}
        {project ? <AgentLiveFeed scan={scan} messages={messages} /> : null}
        {running ? (
          <div className="scan-banner" role="status">
            <p>{stageText(scan)}</p>
            <p>{scan.percent ?? 0}%</p>
            <div className="meter meter-live" role="progressbar" aria-label="Avance del escaneo" aria-valuenow={scan.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${scan.percent ?? 0}%` }} />
            </div>
          </div>
        ) : null}
        {scan?.status === "FAILED" ? (
        <p role="alert">{scan.errorMessage ? `El escaneo falló: ${scan.errorMessage}` : "El escaneo falló"}</p>
      ) : null}
        <ChatThread messages={messages} />
        {sendError ? <p role="alert">{sendError}</p> : null}
        {!canWrite ? <p>Solo un administrador o un miembro puede escribir en el chat.</p> : null}
      </div>
      <footer className="chat-column-footer">
        {completed ? (
          <div className="scan-banner scan-banner-compact" role="status">
            <p>{readyText(scan, messages)}</p>
          </div>
        ) : null}
        <form className="composer" onSubmit={onSend}>
          <input
            aria-label="Ruta local, URL de GitHub o una pregunta"
            placeholder="Ruta local, URL de GitHub o una pregunta"
            value={draft}
            disabled={!canWrite || sending}
            onChange={(event) => onDraft(event.target.value)}
          />
          <button type="submit" className="btn btn-charcoal" disabled={!canWrite || sending || !draft.trim()}>Enviar</button>
        </form>
      </footer>
    </section>
  );
}