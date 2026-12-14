/**
 * Empty-state choices for connecting a GitHub repository or a local folder.
 * The local folder is shown, and this stage explains that only GitHub can be connected.
 *
 * @param {{ onGitHub: () => void, onLocal: () => void }} props Actions for the two cards.
 * @returns {import("react").JSX.Element} The two cards.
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
