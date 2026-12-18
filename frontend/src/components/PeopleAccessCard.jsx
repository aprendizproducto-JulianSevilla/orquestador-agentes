/**
 * Personas que aún pueden iniciar sesión, con selector de rol y botón de quitar.
 * La persona conectada aparece como Activa (tú) y no puede quitarse a sí misma.
 *
 * @param {{ people: Array<object>, canManage: boolean, onChanged: () => void }} props Lista y callback de actualización.
 * @returns {import("react").JSX.Element} Tarjeta de acceso.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { removeUser, updateUserRole } from "../api/users.js";

const ROLES = [
  ["ADMIN", "Administrador"],
  ["MEMBER", "Miembro"],
  ["READONLY", "Solo lectura"],
];

export function PeopleAccessCard({ people, canManage, onChanged }) {
  const [error, setError] = useState("");
  const changeRole = useMutation({
    mutationFn: ({ id, role }) => updateUserRole(id, role),
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (caught) => setError(caught.message),
  });
  const remove = useMutation({
    mutationFn: removeUser,
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (caught) => setError(caught.message),
  });

  return (
    <section className="surface-card" aria-labelledby="people-access">
      <h2 id="people-access">Personas con acceso</h2>
      {error ? <p role="alert">{error}</p> : null}
      {people.length === 0 ? <p>Todavía no hay personas con acceso.</p> : null}
      <ul className="people-list">
        {people.map((person) => (
          <li key={person.id}>
            <div>
              <p className="user-name">{person.displayName}</p>
              <p className="user-role">{person.email}</p>
            </div>
            <label className="visually-hidden" htmlFor={`role-${person.id}`}>Rol de {person.displayName}</label>
            <select
              id={`role-${person.id}`}
              value={person.role}
              disabled={!canManage || changeRole.isPending}
              onChange={(event) => changeRole.mutate({ id: person.id, role: event.target.value })}
            >
              {ROLES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p>{statusLabel(person)}</p>
            {person.self ? null : (
              <button type="button" className="btn btn-outline-charcoal" disabled={!canManage || remove.isPending} onClick={() => remove.mutate(person.id)}>
                Quitar
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function statusLabel(person) {
  if (person.self && person.status === "ACTIVE") {
    return "Activa (tú)";
  }
  if (person.status === "ACTIVE") {
    return "Activo";
  }
  if (person.status === "INVITED") {
    return "Invitada";
  }
  return "Desactivada";
}
