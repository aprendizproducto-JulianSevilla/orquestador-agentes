import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider.jsx";
import { AppLayout } from "./layout/AppLayout.jsx";
import { ChatPage } from "./pages/ChatPage.jsx";
import { LaterPhase } from "./pages/LaterPhase.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { PanelPage } from "./pages/PanelPage.jsx";
import { ReportPage } from "./pages/ReportPage.jsx";
import { ProjectsPage } from "./pages/ProjectsPage.jsx";
import { ProposalsPage } from "./pages/ProposalsPage.jsx";
import { QualityPage } from "./pages/QualityPage.jsx";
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
          <Route path="proyectos" element={<ProjectsPage />} />
          <Route path="pipeline" element={<LaterPhase title="Pipeline" phase="5" />} />
          <Route path="agentes" element={<LaterPhase title="Agentes" phase="5" />} />
          <Route path="registros" element={<LaterPhase title="Registros" phase="6" />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="informe" element={<ReportPage />} />
          <Route path="calidad" element={<QualityPage />} />
          <Route path="desarrollo" element={<ProposalsPage />} />
          <Route path="usuarios" element={<LaterPhase title="Usuarios" phase="6" />} />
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
