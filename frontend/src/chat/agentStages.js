/**
 * Relaciona el progreso del scan y los mensajes del hilo con las cuatro carriles de agentes.
 */
import { criteriaScore } from "./executiveParse.js";

function hasAgent(messages, agent) {
  return (messages || []).some((item) => item.role === "ASSISTANT" && item.agent === agent);
}

export function agentStages(scan, messages) {
  const percent = scan?.percent ?? 0;
  const running = scan?.status === "RUNNING";
  const done = scan?.status === "COMPLETED";
  const score = criteriaScore(messages);
  const lane = (key, label, active, complete, detail) => ({ key, label, status: complete ? "done" : active ? "active" : "idle", detail });

  const coordinatorDone = done && hasAgent(messages, "COORDINATOR");
  const analystDone = hasAgent(messages, "ANALYST");
  const devDone = hasAgent(messages, "DEVELOPER");
  const qaDone = hasAgent(messages, "QA");

  return [
    lane("COORDINATOR", "Coordinador", running && percent < 40, coordinatorDone || (!running && done), "Orquestación y dictamen"),
    lane("ANALYST", "Analista", running && percent >= 15 && percent < 40, analystDone, score ? `Criterios ${score.passed}/${score.total}` : "Criterios README"),
    lane("DEVELOPER", "Dev", running && percent >= 40 && percent < 90, devDone, "OWASP, secretos y duplicados"),
    lane("QA", "QA", running && percent >= 90, qaDone, qaDone ? "COMPLETO - 100%" : "Dictamen final"),
  ];
}

export function liveSteps(scan, messages) {
  const lines = [];
  if (scan?.status === "FAILED" && scan?.errorMessage) {
    lines.push(`Clonado: ${scan.errorMessage}`);
  } else if (scan?.stage) {
    lines.push(`Escaneo: ${scan.stage} (${scan.percent ?? 0}%)`);
  }
  for (const item of messages || []) {
    if (item.role !== "ASSISTANT") {
      continue;
    }
    const head = String(item.content || "").split("\n")[0]?.replace(/^#+\s*/, "");
    if (head) {
      lines.push(`${item.agent}: ${head.slice(0, 80)}`);
    }
  }
  return lines.slice(-8);
}