/**
 * Shows one connected repository and the progress of its latest scan.
 * An administrator can start a scan or ask the page to delete the project.
 * Live events replace the stored scan until the run finishes or fails.
 *
 * @param {{ id: string, owner: string, name: string, branch: string, tokenConfigured: boolean }} project Project returned by the API.
 * @param {boolean} canManage Whether the signed-in user may scan and delete.
 * @param {(project: object) => void} onDelete Opens the delete confirmation.
 * @returns {import("react").JSX.Element} The project card.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import ListGroup from "react-bootstrap/ListGroup";
import ProgressBar from "react-bootstrap/ProgressBar";
import { ApiError } from "../api/http.js";
import { latestScan, openScanEvents, startScan } from "../api/projects.js";

const STAGE_LABELS = {
  cloning: "Clonando el repositorio",
  counting: "Contando archivos",
  reading: "Leyendo archivos",
  completed: "Escaneo completado",
  failed: "El escaneo falló",
};

const SCAN_ERRORS = {
  clone_failed: "No se pudo clonar el repositorio.",
  authentication_failed: "GitHub rechazó el acceso. Revisa el token.",
  branch_not_found: "La rama no existe en el repositorio.",
  token_unreadable: "No se pudo leer el token guardado.",
  token_key_missing: "El servidor no está listo para guardar tokens.",
  scan_failed: "El escaneo no pudo terminar.",
  interrupted: "El escaneo se interrumpió.",
};

export function ProjectCard({ project, canManage, onDelete }) {
  const queryClient = useQueryClient();
  const latest = useQuery({
    queryKey: ["scans", project.id, "latest"],
    queryFn: () => latestScan(project.id),
  });
  const [live, setLive] = useState(null);
  const [activeScanId, setActiveScanId] = useState(null);
  const [streamKey, setStreamKey] = useState(0);
  const scan = live ?? latest.data ?? null;

  useEffect(() => {
    if (latest.data?.status === "RUNNING") {
      setActiveScanId(latest.data.id);
    }
  }, [latest.data?.id, latest.data?.status]);

  useEffect(() => {
    if (!activeScanId) {
      return undefined;
    }
    let timer;
    const remember = (payload) => {
      const next = {
        id: payload.id ?? payload.scanId,
        projectId: payload.projectId ?? project.id,
        status: payload.status,
        percent: payload.percent ?? 0,
        filesRead: payload.filesRead ?? 0,
        filesSkipped: payload.filesSkipped ?? 0,
        paths: payload.paths ?? [],
        errorCode: payload.errorCode ?? null,
        stage: payload.stage ?? "",
      };
      setLive((current) => ({
        ...current,
        ...next,
        paths: payload.paths ?? current?.paths ?? [],
      }));
      return next;
    };
    const close = openScanEvents(project.id, activeScanId, {
      onProgress: remember,
      onCompleted: (payload) => {
        const next = remember(payload);
        queryClient.setQueryData(["scans", project.id, "latest"], next);
        setActiveScanId(null);
      },
      onFailed: (payload) => {
        const next = remember(payload);
        queryClient.setQueryData(["scans", project.id, "latest"], next);
        setActiveScanId(null);
      },
      onError: () => {
        timer = window.setTimeout(() => setStreamKey((value) => value + 1), 1000);
      },
    });
    return () => {
      window.clearTimeout(timer);
      close();
    };
  }, [activeScanId, project.id, queryClient, streamKey]);

  const start = useMutation({
    mutationFn: () => startScan(project.id),
    onSuccess: (created) => {
      setLive(created);
      setActiveScanId(created.id);
      queryClient.setQueryData(["scans", project.id, "latest"], created);
    },
  });

  return (
    <Card className="mb-3">
      <Card.Body>
        <Card.Title as="h2">
          {project.owner}/{project.name}
        </Card.Title>
        <p className="mb-2">Rama {project.branch}</p>
        <p className="mb-3">{project.tokenConfigured ? "Token guardado" : "Sin token"}</p>
        {scan ? <ScanProgress scan={scan} /> : null}
        {start.isError ? <Alert variant="danger">{errorText(start.error)}</Alert> : null}
        {canManage ? (
          <div className="d-flex gap-2">
            <Button
              type="button"
              onClick={() => start.mutate()}
              disabled={start.isPending || scan?.status === "RUNNING"}
            >
              {scan?.status === "RUNNING" ? "Escaneando…" : "Escanear"}
            </Button>
            <Button type="button" variant="outline-danger" onClick={() => onDelete(project)}>
              Eliminar
            </Button>
          </div>
        ) : null}
      </Card.Body>
    </Card>
  );
}

/**
 * Turns an API failure into the sentence shown on the projects page.
 *
 * @param {unknown} error Error thrown by a query or a mutation.
 * @returns {string} Spanish message.
 */
export function errorText(error) {
  if (error instanceof ApiError) {
    const fields = error.problem?.errors?.map((item) => item.message).filter(Boolean);
    if (fields?.length) {
      return fields.join(" ");
    }
    return error.message;
  }
  return "No se pudo completar la solicitud.";
}

function ScanProgress({ scan }) {
  const failed = scan.status === "FAILED";
  return (
    <div className="mb-3">
      <p className="mb-2">{STAGE_LABELS[scan.stage] || "Escaneo"}</p>
      <ProgressBar
        now={scan.percent}
        label={`${scan.percent}%`}
        animated={scan.status === "RUNNING"}
        variant={failed ? "danger" : scan.status === "COMPLETED" ? "success" : undefined}
        aria-label="Avance del escaneo"
      />
      <p className="mt-2 mb-0">
        {scan.filesRead} archivos leídos, {scan.filesSkipped} omitidos.
      </p>
      {failed ? <Alert variant="danger" className="mt-3 mb-0">{SCAN_ERRORS[scan.errorCode] || "El escaneo falló."}</Alert> : null}
      {scan.status === "COMPLETED" ? (
        <>
          <h3 className="h6 mt-3">Archivos leídos</h3>
          {scan.paths?.length ? (
            <ListGroup as="ul" className="path-list">
              {scan.paths.map((item) => (
                <ListGroup.Item as="li" key={item}>
                  <code>{item}</code>
                </ListGroup.Item>
              ))}
            </ListGroup>
          ) : (
            <p className="mb-0">No había archivos para leer.</p>
          )}
        </>
      ) : null}
    </div>
  );
}
