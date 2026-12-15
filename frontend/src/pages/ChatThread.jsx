/**
 * Renders one chat thread.
 * The user's bubble sits on the right and is labeled Tú.
 * Coordinador, Analista, Dev, and QA sit on the left with a role badge and file citations.
 * The PDF action sits under the QA verdict that closes a source analysis.
 *
 * @param {{ messages: object[], verdictId?: string|null, onDownloadPdf?: (() => void)|null }} props Thread and download.
 * @returns {import("react").JSX.Element} The thread.
 */
import { ChatMarkdown } from "./ChatMarkdown.jsx";
import { roleMeta } from "./chatView.js";

export function ChatThread({ messages, verdictId = null, onDownloadPdf = null }) {
  if (!messages || messages.length === 0) {
    return <p>Escribe una ruta, una URL o una pregunta.</p>;
  }
  return (
    <div className="chat-log" aria-live="polite">
      {messages.map((message) => (
        <article key={message.id} className={message.role === "USER" ? "bubble bubble-user" : "bubble bubble-agent"}>
          {message.role === "USER" ? <p>Tú</p> : <span className={`agent-badge ${roleMeta(message.agent).badge}`}>{roleMeta(message.agent).label}</span>}
          <ChatMarkdown text={message.content} />
          {message.citations?.map((citation) => (
            <code key={`${citation.path}:${citation.line}`}>{citation.path}:{citation.line}</code>
          ))}
          {onDownloadPdf && message.id === verdictId ? (
            <button type="button" className="btn btn-charcoal" onClick={onDownloadPdf}>Descargar informe ejecutivo PDF</button>
          ) : null}
        </article>
      ))}
    </div>
  );
}
