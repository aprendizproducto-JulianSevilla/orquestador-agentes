/**
 * Pide confirmación antes de borrar los mensajes del chat abierto.
 * Cancelar mantiene el hilo. Confirmar ejecuta la acción indicada.
 * El padre solo lo muestra cuando la persona puede escribir y el hilo tiene mensajes.
 *
 * @param {{ pending: boolean, onConfirm: () => void }} props Acción de limpiar.
 * @returns {import("react").JSX.Element} Botón o confirmación.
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
