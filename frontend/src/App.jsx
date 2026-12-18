/**
 * Rutas de la aplicación. Quien no ha iniciado sesión ve la página de login.
 * Chat, informe, calidad, registros y usuarios viven bajo el shell.
 * La ruta raíz abre Chat. Las rutas retiradas redirigen a Chat o al informe.
 * @returns {import('react').JSX.Element} El enrutador.
 */
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth/AuthProvider.jsx";
import { AppLayout } from "./layout/AppLayout.jsx";
import { ChatPage } from "./pages/ChatPage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { LogsPage } from "./pages/LogsPage.jsx";
import { ReportPage } from "./pages/ReportPage.jsx";
import { DuplicatesPage } from "./pages/DuplicatesPage.jsx";
import { QualityPage } from "./pages/QualityPage.jsx";
import { UsersPage } from "./pages/UsersPage.jsx";
import { CiCdSettingsPage } from "./pages/CiCdSettingsPage.jsx";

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
          <Route index element={<Navigate to="/chat" replace />} />
          <Route path="chat" element={<ChatPage />} />
          <Route path="informe" element={<ReportPage />} />
          <Route path="calidad" element={<QualityPage />} />
          <Route path="duplicados" element={<DuplicatesPage />} />
          <Route path="registros" element={<LogsPage />} />
          <Route path="usuarios" element={<UsersPage />} />
          <Route path="ajustes-cicd" element={<CiCdSettingsPage />} />
          <Route path="panel" element={<Navigate to="/chat" replace />} />
          <Route path="pipeline" element={<Navigate to="/chat" replace />} />
          <Route path="agentes" element={<Navigate to="/chat" replace />} />
          <Route path="desarrollo" element={<Navigate to="/chat" replace />} />
          <Route path="proyectos" element={<Navigate to="/informe" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/chat" replace />} />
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
