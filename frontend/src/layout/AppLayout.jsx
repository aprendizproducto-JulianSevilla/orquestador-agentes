import { NavLink, Outlet } from "react-router-dom";
import { roleLabel } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";

const LINKS = [
  { to: "/", label: "Panel", end: true },
  { to: "/proyectos", label: "Proyectos" },
  { to: "/pipeline", label: "Pipeline" },
  { to: "/agentes", label: "Agentes" },
  { to: "/registros", label: "Registros" },
  { to: "/chat", label: "Chat" },
  { to: "/informe", label: "Informe" },
  { to: "/calidad", label: "Calidad" },
  { to: "/desarrollo", label: "Desarrollo" },
  { to: "/usuarios", label: "Usuarios" },
];

export function AppLayout() {
  const { user, logout } = useAuth();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <aside className="sidebar">
        <p className="brand">Orquestador</p>
        <nav aria-label="Secciones">
          <ul>
            {LINKS.map((link) => (
              <li key={link.to}>
                <NavLink to={link.to} end={link.end}>
                  {link.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-user">
          <p className="user-name">{user.displayName}</p>
          <p className="user-role">{roleLabel(user.role)}</p>
          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>
      <main id="contenido" className="content">
        <Outlet />
      </main>
    </div>
  );
}
