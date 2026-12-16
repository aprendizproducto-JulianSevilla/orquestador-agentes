/**
 * Inline SVG icons for the shell navigation and multi-agent orchestration lanes.
 * Icons inherit `currentColor` so the sidebar and lane cards can theme strokes
 * without separate asset files or icon fonts.
 *
 * @module ShellIcons
 */

/* --- Sidebar navigation (20×20 stroke icons) --- */

/** Chat command center */
export function IconChat() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 4h14v9H7l-4 3V4z" />
    </svg>
  );
}

/** Executive report */
export function IconReport() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 3h8l3 3v11H6V3z" /><path d="M14 3v4h4M8 10h6M8 13h4" />
    </svg>
  );
}

/** Static quality audit */
export function IconQuality() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M10 2l2.4 4.9 5.4.8-3.9 3.8.9 5.3L10 14.8 5.2 16.8l.9-5.3-3.9-3.8 5.4-.8L10 2z" />
    </svg>
  );
}

/** Duplication metrics */
export function IconDuplicates() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="4" y="4" width="9" height="11" rx="1" /><rect x="7" y="2" width="9" height="11" rx="1" />
    </svg>
  );
}

/** Audit log stream */
export function IconLogs() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 4h10M5 8h10M5 12h7M5 16h5" />
    </svg>
  );
}

/** User administration */
export function IconUsers() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="7" cy="7" r="2.5" /><path d="M2 17c0-3 2.2-5 5-5s5 2 5 5M13 8a2 2 2 0 100-4 2 2 0 000 4M11 17c.3-2.5 2-4 4.5-4" />
    </svg>
  );
}

/** CI/CD integration settings */
export function IconCicd() {
  return (
    <svg aria-hidden viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M4 10a6 6 0 0110.4-4.1M16 10a6 6 0 01-10.4 4.1" /><path d="M16 4v4h-4M4 16v-4h4" />
    </svg>
  );
}

/* --- Orchestration lanes (24×24; keys match agentStages ids) --- */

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
 * Icon beside a lane label in AgentOrchestrationDiagram.
 * @param {{ laneKey: string }} props Agent id from agentStages.
 */
export function AgentLaneIcon({ laneKey }) {
  return AGENT_ICONS[laneKey] || AGENT_ICONS.COORDINATOR;
}

/* --- Route → icon map for AppSidebar NavLink --- */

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
 * Picks the navigation glyph for a router path.
 * @param {{ to: string }} props NavLink `to` value.
 */
export function NavIcon({ to }) {
  const Icon = NAV_ICON[to];
  return Icon ? <Icon /> : null;
}