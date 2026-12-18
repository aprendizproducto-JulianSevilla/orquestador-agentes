/**
 * Barra lateral ejecutiva fija del shell autenticado.
 * Muestra rutas principales con iconos, sesiones de chat guardadas opcionales en `/chat`,
 * una etiqueta estática del motor Node.js y el bloque del usuario con logout.
 * La búsqueda y lista de sesiones provienen de ChatSessionPanel en modo compacto.
 *
 * @returns {import("react").JSX.Element} Columna de navegación izquierda oscura.
 */
import { NavLink, useLocation } from "react-router-dom";
import "./AppSidebar.css";
import { canManageProjects, canUseChat, roleLabel } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { useChatWorkspace } from "../chat/ChatWorkspaceContext.jsx";
import { NavIcon } from "../components/ShellIcons.jsx";
import { ChatSessionPanel } from "../pages/ChatSessionPanel.jsx";

/** Rutas principales; las entradas `admin` se ocultan si el rol no puede gestionar proyectos. */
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
      {/* Marcador de posición hasta que un endpoint de salud indique conectividad en vivo */}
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