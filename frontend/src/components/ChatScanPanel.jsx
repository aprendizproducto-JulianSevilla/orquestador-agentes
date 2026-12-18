/**
 * Tarjeta lateral del repositorio que se discute en el chat.
 * Las barras de idioma salen de las extensiones de las rutas indexadas. Los totales de líneas quedan en blanco si el scan no los guardó.
 *
 * @param {{ project: object, scan: object|null, canScan: boolean, onScan: () => void, onDownload: () => void }} props Proyecto y último scan.
 * @returns {import("react").JSX.Element} Tarjeta del scan.
 */
import { Link } from "react-router-dom";
import { relativeTime } from "../format/relativeTime.js";
import { languageShares } from "../scan/languages.js";

const STAGES = {
  cloning: "Clonando el repositorio",
  counting: "Contando archivos",
  reading: "Leyendo archivos",
  completed: "Escaneo completado",
  failed: "El escaneo falló",
};

export function ChatScanPanel({ project, scan, canScan, onScan, onDownload }) {
  const shares = languageShares(scan?.paths || []);
  const finished = scan?.status === "COMPLETED" ? scan.finishedAt || scan.startedAt : null;

  return (
    <aside className="surface-card scan-card">
      <h2>Escaneo del código</h2>
      <p>{project.owner}/{project.name}</p>
      <p>Rama {project.branch?.trim() ? project.branch : "por defecto"}</p>
      <p><Link to="/informe">se cambia desde Informe</Link></p>
      <p>El escaneo omite .env, claves y node_modules.</p>
      {scan?.stage ? <p>{STAGES[scan.stage] || scan.stage}</p> : null}
      <p>{finished ? `Último escaneo completo: ${relativeTime(finished)}` : "Todavía no hay un escaneo completo."}</p>
      <div className="metric-pair">
        <article className="surface-card">
          <p>archivos</p>
          <p className="kpi-value">{scan?.filesRead ?? 0}</p>
        </article>
        <article className="surface-card">
          <p>líneas</p>
          <p className="kpi-value">{scan?.linesRead ?? "—"}</p>
        </article>
      </div>
      {shares.map((share) => (
        <div key={share.name}>
          <p>{share.name} {share.percent}%</p>
          <div className="meter" aria-hidden="true"><span style={{ width: `${share.percent}%` }} /></div>
        </div>
      ))}
      {(scan?.paths || []).slice(0, 8).map((path) => <p key={path}><code>{path}</code></p>)}
      <button type="button" className="btn btn-outline-charcoal w-100" disabled={!canScan} onClick={onScan}>Volver a escanear</button>
      <button type="button" className="btn btn-outline-charcoal w-100" onClick={onDownload}>Descargar informe</button>
    </aside>
  );
}
