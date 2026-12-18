/**
 * Columna derecha: anillo de cumplimiento, pruebas, duplicación y lista de criterios.
 */
import { useQuery } from "@tanstack/react-query";
import { getDuplicates, getQuality } from "../api/quality.js";
import { criteriaRows, criteriaScore, qaDisplayScore } from "../chat/executiveParse.js";
import { ChatScanPanel } from "./ChatScanPanel.jsx";

function ring(percent) {
  const value = Math.min(100, Math.max(0, percent ?? 0));
  const dash = (value / 100) * 251;
  return (
    <svg className="compliance-ring" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="40" className="ring-track" />
      <circle cx="50" cy="50" r="40" className="ring-fill" strokeDasharray={`${dash} 251`} />
      <text x="50" y="54" textAnchor="middle">{value}%</text>
    </svg>
  );
}

export function ChatDiagnosticsPanel({ project, scan, messages, canScan, running, onScan, onDownloadMarkdown }) {
  const quality = useQuery({ queryKey: ["quality", project?.id], queryFn: () => getQuality(project.id), enabled: Boolean(project?.id) });
  const dup = useQuery({ queryKey: ["duplicates", project?.id], queryFn: () => getDuplicates(project.id), enabled: Boolean(project?.id) });
  const score = criteriaScore(messages);
  const rows = criteriaRows(messages);
  const testFiles = (scan?.paths || []).filter((path) => /\.(test|spec)\./i.test(path)).length;
  const dupPercent = dup.data?.pending ? null : dup.data?.percent;
  const dupHealthy = typeof dupPercent === "number" && dupPercent < 10;
  const qaNote = qaDisplayScore(messages, quality.data);

  return (
    <aside className="diagnostics-panel" aria-label="Métricas y diagnóstico">
      <h2>Métricas &amp; Diagnóstico</h2>
      {score ? (
        <article className="surface-card diag-card">
          <h3>Cumplimiento</h3>
          <div className="diag-ring-row">{ring(score.percent)}<p>{score.percent}% — {score.passed}/{score.total} criterios</p></div>
        </article>
      ) : <p className="diag-hint">El dictamen del coordinador mostrará el cumplimiento.</p>}
      <article className="surface-card diag-card">
        <h3>Pruebas en el escaneo</h3>
        <p className="kpi-value kpi-tests">{testFiles} archivos *.test.*</p>
        <p>Nota QA: {qaNote}/100</p>
      </article>
      {dupPercent != null ? (
        <article className="surface-card diag-card">
          <h3>Duplicidad</h3>
          <p className={dupHealthy ? "diag-ok" : "diag-warn"}>{dupPercent}% {dupHealthy ? "(< 10% saludable)" : "(revisar)"}</p>
        </article>
      ) : null}
      {rows.length > 0 ? (
        <article className="surface-card diag-card criteria-checklist">
          <h3>Checklist</h3>
          <ul>{rows.map((row) => <li key={row.id}><span>{row.id}</span> {row.text} — {row.ok ? "Cumple" : "Incumple"}</li>)}</ul>
        </article>
      ) : null}
      <ChatScanPanel project={project} scan={scan} canScan={canScan && !running} onScan={onScan} onDownload={onDownloadMarkdown} />
    </aside>
  );
}