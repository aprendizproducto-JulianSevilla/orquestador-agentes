/**
 * Preferencias locales de CI/CD para webhooks y bloqueo de PR en FAIL.
 * Los valores permanecen en el navegador hasta que exista un endpoint en el backend.
 */
import { useEffect, useState } from "react";

const KEY = "orquestador_cicd";

function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function CiCdSettingsPage() {
  const [webhookUrl, setWebhookUrl] = useState("");
  const [blockPr, setBlockPr] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const stored = loadSettings();
    setWebhookUrl(stored.webhookUrl || "");
    setBlockPr(Boolean(stored.blockPr));
  }, []);

  const save = (event) => {
    event.preventDefault();
    localStorage.setItem(KEY, JSON.stringify({ webhookUrl: webhookUrl.trim(), blockPr }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <section className="cicd-page">
      <h1>Ajustes CI/CD</h1>
      <p>Configura la integración con GitHub Actions o webhooks. El bloqueo de PR se aplica cuando el veredicto sea FAIL.</p>
      <form className="surface-card cicd-form" onSubmit={save}>
        <label htmlFor="webhook">URL del webhook</label>
        <input id="webhook" type="url" placeholder="https://github.com/.../dispatches" value={webhookUrl} onChange={(e) => setWebhookUrl(e.target.value)} />
        <label className="cicd-check">
          <input type="checkbox" checked={blockPr} onChange={(e) => setBlockPr(e.target.checked)} />
          Bloquear Pull Requests cuando el informe ejecutivo sea RECHAZADO / FAIL
        </label>
        <button type="submit" className="btn btn-charcoal">Guardar preferencias</button>
        {saved ? <p role="status">Preferencias guardadas en este navegador.</p> : null}
      </form>
    </section>
  );
}