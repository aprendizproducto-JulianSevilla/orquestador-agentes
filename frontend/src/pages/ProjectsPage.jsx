import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import Form from "react-bootstrap/Form";
import ListGroup from "react-bootstrap/ListGroup";
import Modal from "react-bootstrap/Modal";
import ProgressBar from "react-bootstrap/ProgressBar";
import { ApiError } from "../api/http.js";
import { connectProject, deleteProject, latestScan, listProjects, openScanEvents, startScan } from "../api/projects.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";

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

export function ProjectsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canManage = canManageProjects(user.role);
  const projects = useQuery({ queryKey: ["projects"], queryFn: listProjects });
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [branch, setBranch] = useState("");
  const [token, setToken] = useState("");
  const [formError, setFormError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);

  const connect = useMutation({
    mutationFn: connectProject,
    onSuccess: () => {
      setRepositoryUrl("");
      setBranch("");
      setToken("");
      setFormError("");
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (error) => setFormError(errorText(error)),
  });
  const remove = useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      setPendingDelete(null);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
    onError: (error) => {
      setPendingDelete(null);
      setFormError(errorText(error));
    },
  });

  function submit(event) {
    event.preventDefault();
    setFormError("");
    connect.mutate({
      repositoryUrl,
      branch,
      token: token.trim() ? token.trim() : null,
    });
  }

  return (
    <div className="projects-page">
      <h1>Proyectos</h1>
      {formError ? <Alert variant="danger">{formError}</Alert> : null}
      {canManage ? (
        <Card className="mb-4">
          <Card.Body>
            <Card.Title as="h2">Conectar repositorio</Card.Title>
            <Form onSubmit={submit}>
              <Form.Group className="mb-3" controlId="repositoryUrl">
                <Form.Label>URL del repositorio</Form.Label>
                <Form.Control
                  value={repositoryUrl}
                  onChange={(event) => setRepositoryUrl(event.target.value)}
                  placeholder="https://github.com/propietario/repo"
                  required
                />
              </Form.Group>
              <Form.Group className="mb-3" controlId="branch">
                <Form.Label>Rama</Form.Label>
                <Form.Control
                  value={branch}
                  onChange={(event) => setBranch(event.target.value)}
                  placeholder="main"
                  required
                />
              </Form.Group>
              <Form.Group className="mb-3" controlId="token">
                <Form.Label>Token (opcional)</Form.Label>
                <Form.Control
                  type="password"
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  autoComplete="off"
                />
                <Form.Text>Se guarda cifrado. Un repositorio público puede conectarse sin token.</Form.Text>
              </Form.Group>
              <Button type="submit" disabled={connect.isPending}>
                {connect.isPending ? "Conectando…" : "Conectar repositorio"}
              </Button>
            </Form>
          </Card.Body>
        </Card>
      ) : null}

      {projects.isPending ? <p>Cargando…</p> : null}
      {projects.isError ? <Alert variant="danger">{errorText(projects.error)}</Alert> : null}
      {projects.data?.length === 0 ? (
        <Card className="mb-4">
          <Card.Body>
            <Card.Title as="h2">Sin proyectos</Card.Title>
            <p className="mb-0">Todavía no hay proyectos conectados.</p>
          </Card.Body>
        </Card>
      ) : null}
      {projects.data?.map((project) => (
        <ProjectCard key={project.id} project={project} canManage={canManage} onDelete={setPendingDelete} />
      ))}

      <Modal show={pendingDelete !== null} onHide={() => setPendingDelete(null)} animation={false}>
        <Modal.Header closeButton>
          <Modal.Title>Eliminar proyecto</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          ¿Eliminar {pendingDelete ? `${pendingDelete.owner}/${pendingDelete.name}` : "este proyecto"}? También se borran sus escaneos, el historial del chat y la auditoría de calidad.
        </Modal.Body>
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={() => setPendingDelete(null)}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => remove.mutate(pendingDelete.id)}
            disabled={remove.isPending}
          >
            Eliminar
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
}

function ProjectCard({ project, canManage, onDelete }) {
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
              {scan.paths.map((path) => (
                <ListGroup.Item as="li" key={path}>
                  <code>{path}</code>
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

function errorText(error) {
  if (error instanceof ApiError) {
    const fields = error.problem?.errors?.map((item) => item.message).filter(Boolean);
    if (fields?.length) {
      return fields.join(" ");
    }
    return error.message;
  }
  return "No se pudo completar la solicitud.";
}
