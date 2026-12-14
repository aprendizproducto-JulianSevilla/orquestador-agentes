/**
 * Explains the three roles that the invitation form can assign.
 * The text matches what the services actually allow.
 *
 * @returns {import("react").JSX.Element} The role guide card.
 */
export function RoleGuide() {
  return (
    <section className="surface-card" aria-labelledby="role-guide">
      <h2 id="role-guide">Qué puede hacer cada rol</h2>
      <p><strong>Administrador.</strong> Gestiona usuarios, proyectos y conexiones. También aprueba cambios y usa el chat.</p>
      <p><strong>Miembro.</strong> Aprueba cambios y usa el chat. No gestiona proyectos ni usuarios.</p>
      <p><strong>Solo lectura.</strong> Consulta el panel, la calidad y el informe. No cambia datos.</p>
    </section>
  );
}
