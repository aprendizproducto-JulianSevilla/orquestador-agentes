/**
 * Shell con barra lateral ejecutiva fija y columna de contenido con scroll.
 * Chat registra controles de sesión en la barra lateral vía el contexto de workspace.
 * @returns {import('react').JSX.Element} Layout alrededor de la página activa.
 */
import { Outlet } from "react-router-dom";
import { ChatWorkspaceProvider } from "../chat/ChatWorkspaceContext.jsx";
import { AppSidebar } from "./AppSidebar.jsx";

export function AppLayout() {
  return (
    <ChatWorkspaceProvider>
      <div className="app-shell">
        <a className="skip-link" href="#contenido">
          Saltar al contenido
        </a>
        <AppSidebar />
        <main id="contenido" className="content">
          <Outlet />
        </main>
      </div>
    </ChatWorkspaceProvider>
  );
}