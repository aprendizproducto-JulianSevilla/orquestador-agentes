/**
 * Cabecera ejecutiva de una línea para el centro de mando del chat.
 */
import { shortenSessionId, verdictLabel } from "../chat/executiveParse.js";
import { projectBranchLabel } from "../utils/projectBranch.js";
import { ChatClearBar } from "../pages/ChatClearBar.jsx";

export function ChatExecutiveHeader({
  project, scan, messages, sessionLabel, canWrite, onDownloadPdf, onClear, clearing, showClear,
}) {
  if (!project) {
    return (
      <header className="exec-header">
        <h1>Chat</h1>
        <div className="exec-header-actions">
          <span className="session-id-label" title={sessionLabel}>{shortenSessionId(sessionLabel)}</span>
        </div>
      </header>
    );
  }
  const verdict = verdictLabel(messages);
  return (
    <header className="exec-header">
      <div className="exec-header-main">
        <h1>{project.owner}/{project.name}</h1>
        <span className="exec-branch">rama {projectBranchLabel(project, scan)}</span>
        <span className={verdict.ok === false ? "exec-badge fail" : verdict.ok ? "exec-badge pass" : "exec-badge"}>{verdict.label}</span>
      </div>
      <div className="exec-header-actions">
        <span className="session-id-label" title={sessionLabel}>{shortenSessionId(sessionLabel)}</span>
        {onDownloadPdf ? (
          <button type="button" className="btn btn-charcoal exec-pdf-btn" onClick={onDownloadPdf}>Descargar Informe Ejecutivo PDF</button>
        ) : null}
        {canWrite && showClear ? <ChatClearBar pending={clearing} onConfirm={onClear} /> : null}
      </div>
    </header>
  );
}