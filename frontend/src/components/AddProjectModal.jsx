/**
 * Diálogo que conecta un repositorio de GitHub y puede iniciar su primer scan.
 * Probar conexión valida la forma de la URL. Una carpeta local se rechaza en esta etapa.
 *
 * @param {{ onClose: () => void, onCreated: () => void }} props Callbacks de cierre y actualización.
 * @returns {import("react").JSX.Element} El diálogo.
 */
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { connectProject, startScan } from "../api/projects.js";
import { previewGitHubUrl } from "../projects/githubPreview.js";

export function AddProjectModal({ onClose, onCreated }) {
  const [tab, setTab] = useState("github");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [token, setToken] = useState("");
  const [folder, setFolder] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: async () => {
      const project = await connectProject({ repositoryUrl, branch, token });
      await startScan(project.id);
      return project;
    },
    onSuccess: () => onCreated(),
    onError: (caught) => setError(caught.message),
  });

  function probe() {
    const parsed = previewGitHubUrl(repositoryUrl);
    setNotice(parsed ? `El repositorio es ${parsed.owner}/${parsed.name}.` : "Usa una URL https de GitHub.");
  }

  function chooseFolder() {
    setNotice("En esta etapa solo se conectan repositorios de GitHub.");
  }

  return (
    <div className="modal-backdrop" role="presentation">
      <form className="surface-card task-modal" role="dialog" aria-labelledby="add-project" onSubmit={(event) => {
        event.preventDefault();
        setError("");
        if (tab === "local") {
          chooseFolder();
          return;
        }
        save.mutate();
      }}>
        <h2 id="add-project">Agregar proyecto</h2>
        {error ? <p role="alert">{error}</p> : null}
        {notice ? <p>{notice}</p> : null}
        <div className="modal-actions">
          <button type="button" className={tab === "github" ? "btn btn-charcoal" : "btn btn-outline-charcoal"} onClick={() => setTab("github")}>Repositorio de GitHub</button>
          <button type="button" className={tab === "local" ? "btn btn-charcoal" : "btn btn-outline-charcoal"} onClick={() => setTab("local")}>Carpeta local</button>
        </div>
        {tab === "github" ? (
          <>
            <label htmlFor="repo-url">URL</label>
            <input id="repo-url" value={repositoryUrl} onChange={(event) => setRepositoryUrl(event.target.value)} required />
            <label htmlFor="repo-branch">Rama</label>
            <input id="repo-branch" value={branch} onChange={(event) => setBranch(event.target.value)} placeholder="predeterminada del remoto" />
            <label htmlFor="repo-token">Token de acceso</label>
            <input id="repo-token" type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" />
            <button type="button" className="btn btn-outline-charcoal" onClick={probe}>Probar conexión</button>
          </>
        ) : (
          <>
            <label htmlFor="folder-path">Ruta de la carpeta</label>
            <input id="folder-path" value={folder} onChange={(event) => setFolder(event.target.value)} />
            <button type="button" className="btn btn-outline-charcoal" onClick={chooseFolder}>Elegir carpeta...</button>
          </>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline-charcoal" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-charcoal" disabled={save.isPending}>Agregar y escanear</button>
        </div>
      </form>
    </div>
  );
}
