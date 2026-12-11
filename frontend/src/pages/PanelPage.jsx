import { roleLabel } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";

export function PanelPage() {
  const { user } = useAuth();

  return (
    <>
      <h1>Panel general</h1>
      <p>
        Hola, {user.displayName}. Tu rol es {roleLabel(user.role)}.
      </p>
      <section className="panel-card" aria-labelledby="active-project">
        <h2 id="active-project">Proyecto activo</h2>
        <p>Todavía no hay un proyecto conectado. En la siguiente fase podrás conectar un repositorio de GitHub.</p>
      </section>
    </>
  );
}
