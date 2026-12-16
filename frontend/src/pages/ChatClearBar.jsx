/**
 * Asks before deleting the messages of the open chat.
 * Cancel keeps the thread. Confirm calls the given action.
 * The parent shows this only when the person can write and the thread has messages.
 *
 * @param {{ pending: boolean, onConfirm: () => void }} props Clear action.
 * @returns {import("react").JSX.Element} The button or the confirmation.
 */
import { useState } from "react";

export function ChatClearBar({ pending, onConfirm }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <button type="button" className="btn btn-outline-charcoal chat-clear-btn" onClick={() => setOpen(true)}>
        Limpiar chat
      </button>
    );
  }
  return (
    <div className="chat-confirm" role="group" aria-label="Confirmar limpieza">
      <p>¿Eliminar los mensajes de este chat?</p>
      <button type="button" className="btn btn-outline-charcoal" onClick={() => setOpen(false)} disabled={pending}>Cancelar</button>
      <button type="button" className="btn btn-charcoal" onClick={onConfirm} disabled={pending}>Confirmar</button>
    </div>
  );
}
