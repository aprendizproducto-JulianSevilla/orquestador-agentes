/**
 * Placeholder for a section that is not available in this phase.
 * @param {{ title: string, phase: string }} props Heading and phase name.
 * @returns {import('react').JSX.Element} A short explanation.
 */
export function LaterPhase({ title, phase }) {
  return (
    <>
      <h1>{title}</h1>
      <p>Esta sección forma parte de la fase {phase}. Todavía no está disponible.</p>
    </>
  );
}
