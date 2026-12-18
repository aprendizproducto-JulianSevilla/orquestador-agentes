/**
 * Pantalla en dos columnas para invitar personas y revisar quién tiene acceso.
 * La columna izquierda es la invitación y la guía de roles; la derecha, la lista.
 *
 * @returns {import("react").JSX.Element} Página de usuarios.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listUsers } from "../api/users.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { InviteUserCard } from "../components/InviteUserCard.jsx";
import { PeopleAccessCard } from "../components/PeopleAccessCard.jsx";
import { RoleGuide } from "../components/RoleGuide.jsx";

export function UsersPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = canManageProjects(user.role);
  const people = useQuery({ queryKey: ["users"], queryFn: listUsers });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ["users"] });
  }

  return (
    <>
      <h1>Usuarios y roles</h1>
      {people.isError ? <p role="alert">{people.error.message}</p> : null}
      <div className="users-layout">
        <div className="users-side">
          <InviteUserCard canManage={canManage} onInvited={refresh} />
          <RoleGuide />
        </div>
        <PeopleAccessCard people={people.data ?? []} canManage={canManage} onChanged={refresh} />
      </div>
    </>
  );
}
