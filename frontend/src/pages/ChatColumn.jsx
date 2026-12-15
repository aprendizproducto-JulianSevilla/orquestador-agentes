/**
 * The open thread, the agent focus, and the scan metrics.
 * The completed banner uses the counts the scan and the messages already have.
 * The composer stays at the bottom for a path, a GitHub URL, or a question.
 *
 * @param {object} props Thread state owned by the chat page.
 * @returns {import("react").JSX.Element} The conversation column.
 */
import { ChatScanPanel } from "../components/ChatScanPanel.jsx";
import { ChatClearBar } from "./ChatClearBar.jsx";
import { ChatThread } from "./ChatThread.jsx";
import { FOCUS, readyText, stageText } from "./chatView.js";

export function ChatColumn({
  title, sessionLabel, canWrite, messages, agent, onAgent, scan, running, draft, onDraft,
  onSend, sending, sendError, clearError, onClear, clearing, onDownloadPdf, project, canScan, onScan, onDownloadMarkdown,
}) {
  const completed = scan?.status === "COMPLETED" && !running;
  return (
    <section>
      <header className="page-heading">
        <h1>{title}</h1>
        <div className="heading-actions">
          <p>{sessionLabel}</p>
          {canWrite && messages?.length > 0 ? <ChatClearBar pending={clearing} onConfirm={onClear} /> : null}
        </div>
      </header>
      {clearError ? <p role="alert">{clearError}</p> : null}
      <div className="agent-pills" role="group" aria-label="Enfoque">
        {FOCUS.map((option) => (
          <button
            type="button"
            key={option.value}
            className={agent === option.value ? "btn btn-charcoal" : "btn btn-outline-charcoal"}
            disabled={!canWrite}
            onClick={() => onAgent(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {running ? (
        <div className="scan-banner" role="status">
          <p>{stageText(scan)}</p>
          <p>{scan.percent ?? 0}%</p>
          <div className="meter meter-live" role="progressbar" aria-label="Avance del escaneo" aria-valuenow={scan.percent ?? 0} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${scan.percent ?? 0}%` }} />
          </div>
        </div>
      ) : null}
      {completed ? (
        <div className="scan-banner" role="status">
          <p>{readyText(scan, messages)}</p>
          {onDownloadPdf ? (
            <button type="button" className="btn btn-charcoal" onClick={onDownloadPdf}>Descargar informe ejecutivo PDF</button>
          ) : null}
        </div>
      ) : null}
      {scan?.status === "FAILED" ? <p role="alert">El escaneo falló</p> : null}
      <div className={project ? "chat-layout" : ""}>
        <div>
          <ChatThread messages={messages} />
          {sendError ? <p role="alert">{sendError}</p> : null}
          {!canWrite ? <p>Solo un administrador o un miembro puede escribir en el chat.</p> : null}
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
        </div>
        {project ? (
          <details className="scan-drawer" open>
            <summary>Métricas del escaneo</summary>
            <ChatScanPanel project={project} scan={scan} canScan={canScan && !running} onScan={onScan} onDownload={onDownloadMarkdown} />
          </details>
        ) : null}
      </div>
    </section>
  );
}
