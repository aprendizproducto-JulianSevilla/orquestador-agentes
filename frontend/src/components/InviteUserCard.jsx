/**
 * Formulario que invita a una persona con correo, rol y contraseña inicial.
 * Solo un administrador puede enviarlo. La contraseña se envía una vez y no se vuelve a mostrar.
 *
 * @param {{ canManage: boolean, onInvited: () => void }} props Quién puede enviar y callback de actualización.
 * @returns {import("react").JSX.Element} Tarjeta de invitación.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { inviteUser } from "../api/users.js";

const ROLES = [
  ["ADMIN", "Administrador"],
  ["MEMBER", "Miembro"],
  ["READONLY", "Solo lectura"],
];

export function InviteUserCard({ canManage, onInvited }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("MEMBER");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const invite = useMutation({
    mutationFn: inviteUser,
    onSuccess: () => {
      setEmail("");
      setPassword("");
      setRole("MEMBER");
      setError("");
      onInvited();
    },
    onError: (caught) => setError(caught.message),
  });

  function onSubmit(event) {
    event.preventDefault();
    setError("");
    invite.mutate({ email, role, password });
  }

  return (
    <section className="surface-card" aria-labelledby="invite-user">
      <h2 id="invite-user">Invitar usuario</h2>
      {error ? <p role="alert">{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="invite-email">Correo electrónico</label>
        <input id="invite-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={!canManage} />
        <label htmlFor="invite-role">Rol</label>
        <select id="invite-role" value={role} onChange={(event) => setRole(event.target.value)} disabled={!canManage}>
          {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <label htmlFor="invite-password">Contraseña inicial</label>
        <input id="invite-password" type="password" value={password} minLength={12} onChange={(event) => setPassword(event.target.value)} required disabled={!canManage} />
        <button type="submit" className="btn btn-charcoal w-100" disabled={!canManage || invite.isPending}>
          {invite.isPending ? "Enviando…" : "Enviar invitación"}
        </button>
      </form>
    </section>
  );
}
