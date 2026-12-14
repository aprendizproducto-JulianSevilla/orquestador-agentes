/**
 * Application routes. A signed-out person sees the login page.
 * Projects, quality, chat, development, and the report sit under the shell.
 * @returns {import('react').JSX.Element} The router.
 */
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider.jsx";
import { AppLayout } from "./layout/AppLayout.jsx";
import { ChatPage } from "./pages/ChatPage.jsx";
import { AgentsPage } from "./pages/AgentsPage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { LogsPage } from "./pages/LogsPage.jsx";
import { PipelinePage } from "./pages/PipelinePage.jsx";
import { PanelPage } from "./pages/PanelPage.jsx";
import { ReportPage } from "./pages/ReportPage.jsx";
import { QualityPage } from "./pages/QualityPage.jsx";
import { UsersPage } from "./pages/UsersPage.jsx";
import { Outlet } from "react-router-dom";

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) {
    return <p className="login-status">Cargando…</p>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<PanelPage />} />
          <Route path="proyectos" element={<Navigate to="/informe" replace />} />
          <Route path="pipeline" element={<PipelinePage />} />
          <Route path="agentes" element={<AgentsPage />} />
          <Route path="registros" element={<LogsPage />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="informe" element={<ReportPage />} />
          <Route path="calidad" element={<QualityPage />} />
          <Route path="desarrollo" element={<Navigate to="/pipeline" replace />} />
          <Route path="usuarios" element={<UsersPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
