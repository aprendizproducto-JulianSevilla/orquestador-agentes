/**
 * Two-column screen for inviting people and reviewing who has access.
 * The left column is the invitation and the role guide. The right column is the list.
 *
 * @returns {import("react").JSX.Element} The users page.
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
