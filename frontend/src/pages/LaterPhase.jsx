/**
 * Marcador de posición para una sección no disponible en esta fase.
 * @param {{ title: string, phase: string }} props Título y nombre de la fase.
 * @returns {import('react').JSX.Element} Breve explicación.
 */
export function LaterPhase({ title, phase }) {
  return (
    <>
      <h1>{title}</h1>
      <p>Esta sección forma parte de la fase {phase}. Todavía no está disponible.</p>
    </>
  );
}
