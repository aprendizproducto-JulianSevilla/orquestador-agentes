/**
 * Opciones de estado vacío para conectar un repositorio de GitHub o una carpeta local.
 * Se muestra la carpeta local y esta etapa explica que solo se puede conectar GitHub.
 *
 * @param {{ onGitHub: () => void, onLocal: () => void }} props Acciones de las dos tarjetas.
 * @returns {import("react").JSX.Element} Las dos tarjetas.
 */
export function ConnectChoices({ onGitHub, onLocal }) {
  return (
    <div className="connect-choices">
      <section className="surface-card">
        <h2>Repositorio de GitHub</h2>
        <button type="button" className="btn btn-charcoal" onClick={onGitHub}>Conectar GitHub</button>
      </section>
      <section className="surface-card">
        <h2>Carpeta local</h2>
        <button type="button" className="btn btn-outline-charcoal" onClick={onLocal}>Elegir carpeta</button>
      </section>
    </div>
  );
}
