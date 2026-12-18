/**
 * Scans anteriores como línea de archivos leídos y tabla breve.
 * La letra y el delta de puntos se omiten cuando ese scan no tiene score almacenado.
 *
 * @param {{ scans: object[], branch: string, grade: string }} props Filas del historial.
 * @returns {import("react").JSX.Element} Sección de historial.
 */
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const STATUS = { RUNNING: "En curso", COMPLETED: "Listo", FAILED: "Falló" };

export function ReportHistory({ scans, branch, grade }) {
  const points = [...scans].reverse().map((scan) => ({
    label: label(scan.startedAt),
    filesRead: Number.isFinite(scan.filesRead) ? scan.filesRead : 0,
  }));

  return (
    <section>
      <h2>Historial de escaneos</h2>
      {scans.length === 0 ? <p>Todavía no hay escaneos.</p> : null}
      {points.length ? (
        <div className="report-chart" aria-label="Evolución del avance">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={points}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="filesRead" name="Archivos leídos" stroke="#0072CE" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : null}
      {scans.length ? (
        <table>
          <caption className="visually-hidden">Escaneos anteriores</caption>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Rama</th>
              <th>Usuario</th>
              <th>Estado</th>
              <th>Calificación</th>
              <th>Diferencia</th>
              <th>Leídos</th>
            </tr>
          </thead>
          <tbody>
            {scans.map((scan, index) => (
              <tr key={scan.id}>
                <td>{label(scan.startedAt)}</td>
                <td>{branch}</td>
                <td>—</td>
                <td>{STATUS[scan.status] || scan.status}</td>
                <td>{index === 0 && scan.status === "COMPLETED" ? grade : "—"}</td>
                <td>—</td>
                <td>{scan.filesRead}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </section>
  );
}

function label(value) {
  if (!value) return "";
  return new Date(value).toLocaleString("es", { dateStyle: "short", timeStyle: "short" });
}
