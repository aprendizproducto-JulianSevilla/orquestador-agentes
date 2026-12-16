/**
 * Fixed executive sidebar for the authenticated shell.
 * Renders primary routes with icons, optional saved chat sessions on `/chat`,
 * a static Node.js engine label, and the signed-in user block with logout.
 * Session search and list UI come from ChatSessionPanel in compact mode.
 *
 * @returns {import("react").JSX.Element} The dark left navigation column.
 */
import { NavLink, useLocation } from "react-router-dom";
import "./AppSidebar.css";
import { canManageProjects, canUseChat, roleLabel } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { useChatWorkspace } from "../chat/ChatWorkspaceContext.jsx";
import { NavIcon } from "../components/ShellIcons.jsx";
import { ChatSessionPanel } from "../pages/ChatSessionPanel.jsx";

/** Primary routes; `admin` entries hide unless the role may manage projects. */
const LINKS = [
  { to: "/chat", label: "Chat" },
  { to: "/informe", label: "Informe" },
  { to: "/calidad", label: "Calidad" },
  { to: "/duplicados", label: "Duplicados" },
  { to: "/registros", label: "Registros" },
  { to: "/usuarios", label: "Usuarios", admin: true },
  { to: "/ajustes-cicd", label: "Ajustes CI/CD" },
];

export function AppSidebar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const workspace = useChatWorkspace();

  // Administrators see Usuarios; members and readers do not.
  const links = LINKS.filter((link) => !link.admin || canManageProjects(user.role));

  // ChatPage registers workspace handlers; readers never get the session list.
  const showSessions = location.pathname === "/chat" && canUseChat(user.role) && workspace;

  return (
    <aside className="sidebar-executive" aria-label="Navegación principal">
      <p className="brand-executive">Orquestador</p>
      <nav aria-label="Secciones">
        <ul className="nav-executive">
          {links.map((link) => (
            <li key={link.to}>
              <NavLink to={link.to} className={({ isActive }) => (isActive ? "active nav-executive-link" : "nav-executive-link")}>
                <NavIcon to={link.to} />
                <span>{link.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      {showSessions ? (
        <div className="sidebar-sessions">
          <ChatSessionPanel
            compact
            sessions={workspace.sessions}
            activeId={workspace.activeId}
            busy={workspace.busy}
            onSelect={workspace.onSelect}
            onCreate={workspace.onCreate}
            onDelete={workspace.onDelete}
          />
        </div>
      ) : null}
      {/* Placeholder until a health endpoint drives live connectivity */}
      <p className="engine-status" role="status">Conectado · Node.js 22</p>
      <div className="sidebar-user-executive">
        <p className="user-name">{user.displayName}</p>
        <p className="user-role">{roleLabel(user.role)}</p>
        <button type="button" className="btn btn-outline-light btn-sm" onClick={() => logout.mutate()} disabled={logout.isPending}>
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}