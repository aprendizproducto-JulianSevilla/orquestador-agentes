/**
 * Iconos SVG en línea para la navegación del shell y las carriles de orquestación multiagente.
 * Los iconos heredan `currentColor` para que la barra lateral y las tarjetas de carril tematicen trazos
 * sin archivos de assets ni fuentes de iconos aparte.
 *
 * @module ShellIcons
 */

/* --- Navegación lateral (iconos de trazo 20×20) --- */

/** Centro de mando del chat */
export function IconChat() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 4h14v9H7l-4 3V4z" />
    </svg>
  );
}

/** Informe ejecutivo */
export function IconReport() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 3h8l3 3v11H6V3z" /><path d="M14 3v4h4M8 10h6M8 13h4" />
    </svg>
  );
}

/** Auditoría de calidad estática */
export function IconQuality() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M10 2l2.4 4.9 5.4.8-3.9 3.8.9 5.3L10 14.8 5.2 16.8l.9-5.3-3.9-3.8 5.4-.8L10 2z" />
    </svg>
  );
}

/** Métricas de duplicación */
export function IconDuplicates() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="4" width="9" height="11" rx="1" /><rect x="7" y="2" width="9" height="11" rx="1" />
    </svg>
  );
}

/** Flujo del registro de auditoría */
export function IconLogs() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 4h10M5 8h10M5 12h7M5 16h5" />
    </svg>
  );
}

/** Administración de usuarios */
export function IconUsers() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="7" cy="7" r="2.5" /><path d="M2 17c0-3 2.2-5 5-5s5 2 5 5M13 8a2 2 2 0 100-4 2 2 0 000 4M11 17c.3-2.5 2-4 4.5-4" />
    </svg>
  );
}

/** Ajustes de integración CI/CD */
export function IconCicd() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M4 10a6 6 0 0110.4-4.1M16 10a6 6 0 01-10.4 4.1" /><path d="M16 4v4h-4M4 16v-4h4" />
    </svg>
  );
}

/* --- Carriles de orquestación (24×24; claves coinciden con ids de agentStages) --- */

const AGENT_ICONS = {
  COORDINATOR: (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="7" r="3" /><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6" /><path d="M12 13v3M10 16h4" />
    </svg>
  ),
  ANALYST: (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 18l6-8 4 5 6-9" /><circle cx="18" cy="6" r="2" />
    </svg>
  ),
  DEVELOPER: (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M8 9l-4 3 4 3M16 9l4 3-4 3M11 7l2 10" />
    </svg>
  ),
  QA: (
    <svg aria-hidden viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M9 11l2 2 5-5" /><rect x="4" y="4" width="16" height="16" rx="2" />
    </svg>
  ),
};

/**
 * Icono junto a la etiqueta de carril en AgentOrchestrationDiagram.
 * @param {{ laneKey: string }} props Id de agente de agentStages.
 */
export function AgentLaneIcon({ laneKey }) {
  return AGENT_ICONS[laneKey] || AGENT_ICONS.COORDINATOR;
}

/* --- Mapa ruta → icono para NavLink de AppSidebar --- */

const NAV_ICON = {
  "/chat": IconChat,
  "/informe": IconReport,
  "/calidad": IconQuality,
  "/duplicados": IconDuplicates,
  "/registros": IconLogs,
  "/usuarios": IconUsers,
  "/ajustes-cicd": IconCicd,
};

/**
 * Elige el glifo de navegación para una ruta del router.
 * @param {{ to: string }} props Valor `to` del NavLink.
 */
export function NavIcon({ to }) {
  const Icon = NAV_ICON[to];
  return Icon ? <Icon /> : null;
}