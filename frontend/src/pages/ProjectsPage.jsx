/**
 * Lista repositorios conectados y el formulario para conectar uno nuevo.
 * Solo un administrador ve el formulario y la confirmación de eliminación.
 * Cada repositorio lo renderiza una tarjeta de proyecto que gestiona su scan.
 * El formulario limpia URL, rama y token tras una conexión exitosa.
 * Eliminar pide confirmación antes de quitar el proyecto y su historial.
 *
 * @returns {import("react").JSX.Element} Página de proyectos.
 */
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Alert from "react-bootstrap/Alert";
import Button from "react-bootstrap/Button";
import Card from "react-bootstrap/Card";
import Form from "react-bootstrap/Form";
import Modal from "react-bootstrap/Modal";
import { connectProject, deleteProject, listProjects } from "../api/projects.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { errorText, ProjectCard } from "../components/ProjectCard.jsx";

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
