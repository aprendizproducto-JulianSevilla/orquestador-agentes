/**
 * Explica los tres roles que el formulario de invitación puede asignar.
 * El texto coincide con lo que los servicios permiten en la práctica.
 *
 * @returns {import("react").JSX.Element} Tarjeta guía de roles.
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
