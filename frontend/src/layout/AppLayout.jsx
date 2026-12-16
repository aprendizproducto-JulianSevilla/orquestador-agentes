/**
 * Shell with a fixed executive sidebar and a scrolling content column.
 * Chat registers session controls on the sidebar through workspace context.
 * @returns {import('react').JSX.Element} The layout around the active page.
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