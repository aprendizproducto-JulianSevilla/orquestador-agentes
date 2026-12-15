/**
 * Shows the measured duplicate blocks for the active project.
 * The percent, the line counts, and the fragments come from the scan. Nothing is estimated.
 *
 * @returns {import("react").JSX.Element} The duplicates page.
 */
import { useQuery } from "@tanstack/react-query";
import { listProjects } from "../api/projects.js";
import { getDuplicates } from "../api/quality.js";

export function DuplicatesPage() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const project = projects.data?.[0] ?? null;
  const report = useQuery({
    queryKey: ["duplicates", project?.id],
    queryFn: () => getDuplicates(project.id),
    enabled: Boolean(project?.id),
  });
  const data = report.data;

  return (
    <section>
      <h1>Duplicados</h1>
      {!project ? <p>Todavía no hay un proyecto seleccionado.</p> : null}
      {project && data?.pending ? <p>Todavía no hay un análisis de duplicados.</p> : null}
      {data && !data.pending ? (
        <>
          <p>{data.percent} %</p>
          <p>{data.duplicatedLines} de {data.totalLines} líneas, {data.blockCount} bloques.</p>
          <p>Archivos afectados: {data.affectedFiles.length ? data.affectedFiles.join(", ") : "ninguno"}.</p>
          {data.blocks.slice(0, 8).map((block) => (
            <article key={`${block.lines}-${block.occurrences.map((item) => item.path).join("|")}`}>
              <h2>{block.lines} líneas</h2>
              <ul>
                {block.occurrences.map((item) => (
                  <li key={`${item.path}:${item.start}`}>{item.path}:{item.start}-{item.end}</li>
                ))}
              </ul>
            </article>
          ))}
        </>
      ) : null}
    </section>
  );
}
