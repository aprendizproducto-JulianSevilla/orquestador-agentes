/**
 * Configuración de Analista, Desarrollador y QA, más el acceso al proyecto.
 * Cada tarjeta guarda por separado. El campo de token nunca muestra un secreto almacenado.
 *
 * @returns {import("react").JSX.Element} Página de agentes.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { loadAgents, saveAgents } from "../api/agents.js";
import { canManageProjects } from "../auth/roles.js";
import { useAuth } from "../auth/AuthProvider.jsx";
import { AgentCard } from "../components/AgentCard.jsx";
import { ProjectAccessCard } from "../components/ProjectAccessCard.jsx";

export function AgentsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const config = useQuery({ queryKey: ["agents"], queryFn: loadAgents });
  const save = useMutation({
    mutationFn: saveAgents,
    onSuccess: (data) => queryClient.setQueryData(["agents"], data),
  });
  const canSave = canManageProjects(user.role);

  return (
    <>
      <h1>Agentes</h1>
      {config.isError ? <p role="alert">{config.error.message}</p> : null}
      {save.isError ? <p role="alert">{save.error.message}</p> : null}
      {config.data ? (
        <div className="agent-stack">
          {config.data.agents.map((agent) => (
            <AgentCard key={agent.role} agent={agent} canSave={canSave && !save.isPending} onSave={(body) => save.mutate({ agents: [body] })} />
          ))}
          <ProjectAccessCard
            project={config.data.project}
            patterns={config.data.excludedPatterns}
            canSave={canSave && !save.isPending}
            onSave={(body) => save.mutate(body)}
          />
        </div>
      ) : null}
    </>
  );
}
