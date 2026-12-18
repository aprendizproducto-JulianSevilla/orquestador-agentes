/**
 * Renderiza un hilo de chat.
 * La burbuja del usuario queda a la derecha con la etiqueta Tú.
 * Coordinador, Analista, Dev y QA quedan a la izquierda con badge de rol y citas de archivo.
 * La acción PDF va bajo el veredicto de QA que cierra un análisis fuente.
 *
 * @param {{ messages: object[], verdictId?: string|null, onDownloadPdf?: (() => void)|null }} props Hilo y descarga.
 * @returns {import("react").JSX.Element} El hilo.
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
