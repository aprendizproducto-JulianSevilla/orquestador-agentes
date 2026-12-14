/**
 * Password login and the link to GitHub when that provider is configured.
 * A failed login shows the problem message and keeps the form usable.
 * The GitHub button is hidden when the server reports that OAuth is off.
 * @returns {import('react').JSX.Element} The login page.
 * Query parameter error= explains a rejected GitHub return.
 * Submitting sends the email and password to the session endpoint.
 */
import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Form from "react-bootstrap/Form";
import { api } from "../api/http.js";
import { useAuth } from "../auth/AuthProvider.jsx";

const OAUTH_ERRORS = {
  not_invited: "Tu cuenta de GitHub no está invitada. Pide acceso a un administrador.",
  inactive: "Tu cuenta no está activa. Pide acceso a un administrador.",
  github_email: "GitHub no entregó un correo verificado. Autoriza el acceso al correo e inténtalo de nuevo.",
  github_conflict: "Esa cuenta de GitHub ya está vinculada a otra persona.",
  github_profile: "GitHub no entregó el identificador de la cuenta.",
  oauth: "No se pudo completar el inicio de sesión con GitHub.",
};

export function LoginPage() {
  const { user, loading, sessionError, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const providers = useQuery({
    queryKey: ["providers"],
    queryFn: () => api("/api/auth/providers"),
    retry: false,
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [formError, setFormError] = useState("");

  if (loading) {
    return <p className="login-status">Cargando…</p>;
  }
  if (user) {
    return <Navigate to="/" replace />;
  }

  const oauthError = OAUTH_ERRORS[params.get("error")] || "";
  const visibleError = formError || oauthError || sessionError;
  const githubReady = providers.data?.github === true;

  async function onSubmit(event) {
    event.preventDefault();
    setFormError("");
    try {
      await login.mutateAsync({ email, password });
      navigate("/");
    } catch (error) {
      setFormError(error.message || "No se pudo iniciar sesión.");
    }
  }

  return (
    <main className="login-page" id="contenido">
      <section className="login-card">
        <h1>Orquestador</h1>
        <p className="login-lead">Iniciar sesión</p>
        {visibleError ? <Alert variant="danger">{visibleError}</Alert> : null}
        {githubReady ? (
          <a className="btn btn-charcoal w-100" href="/oauth2/authorization/github">
            Continuar con GitHub
          </a>
        ) : (
          <button type="button" className="btn btn-charcoal w-100" disabled>
            Continuar con GitHub
          </button>
        )}
        {!githubReady ? (
          <p className="login-help" id="github-unavailable">
            GitHub no está configurado en este entorno.
          </p>
        ) : null}
        <p className="login-divider">o con tu correo</p>
        <Form onSubmit={onSubmit}>
          <Form.Group className="mb-3" controlId="email">
            <Form.Label>Correo</Form.Label>
            <Form.Control
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Form.Group>
          <Form.Group className="mb-3" controlId="password">
            <Form.Label>Contraseña</Form.Label>
            <Form.Control
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Form.Group>
          <button type="submit" className="btn btn-outline-charcoal w-100" disabled={login.isPending}>
            {login.isPending ? "Entrando…" : "Entrar"}
          </button>
        </Form>
        <button type="button" className="forgot-password" disabled aria-describedby="forgot-help">
          ¿Olvidaste tu contraseña?
        </button>
        <p id="forgot-help" className="login-help">
          Pide acceso a un administrador.
        </p>
        <p className="login-invite">Solo pueden entrar personas invitadas. Pide acceso a un administrador.</p>
      </section>
    </main>
  );
}
