/**
 * Local stand-in for the language model used until a real provider is configured.
 * It cites up to three scanned paths whose names appear in the question.
 * Every citation uses line 1 because the scan does not keep source text.
 * @param {{ agent: string, message: string, paths: string[], history: object[] }} request Chat turn.
 * @returns {{ content: string, citations: Array<{ path: string, line: number }> }} Reply and citations.
 */
const MAX_CITATIONS = 3;
const LINE = 1;

export function complete(request) {
  const chosen = selectPaths(request.paths, request.message);
  if (chosen.length === 0) {
    return { content: emptyReply(request.agent, request.history), citations: [] };
  }
  const citations = chosen.map((filePath) => ({ path: filePath, line: LINE }));
  return { content: reply(request.agent, request.message, citations, request.history), citations };
}

export function selectPaths(paths, message) {
  if (!paths || paths.length === 0) {
    return [];
  }
  const words = tokens(message);
  const matched = paths.filter((filePath) => words.some((token) => filePath.toLowerCase().includes(token))).slice(0, MAX_CITATIONS);
  if (matched.length > 0) {
    return matched;
  }
  return paths.slice(0, MAX_CITATIONS);
}

function tokens(message) {
  if (message == null || String(message).trim() === "") {
    return [];
  }
  const words = [];
  for (const part of String(message).toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (part.length >= 3) {
      words.push(part);
    }
  }
  return words;
}

function reply(agent, message, citations, history) {
  const quoted = shorten(message);
  const cited = citations.map((citation) => `${citation.path}:${citation.line}`).join(", ");
  let text;
  if (agent === "ANALYST") {
    text = `Como analista, sobre «${quoted}», revisaría ${cited}.`;
  } else if (agent === "DEVELOPER") {
    text = `Como desarrollador, «${quoted}» se puede mirar en ${cited}. No escribo en main.`;
  } else {
    text = `Como QA, el caso de «${quoted}» parte de ${cited}.`;
  }
  if (history && history.length > 0) {
    return `${text} Sigo la conversación anterior.`;
  }
  return text;
}

function emptyReply(agent, history) {
  let text;
  if (agent === "ANALYST") {
    text = "Como analista, no hay archivos leídos en el escaneo, así que no puedo citar código.";
  } else if (agent === "DEVELOPER") {
    text = "Como desarrollador, no hay archivos leídos en el escaneo, así que no puedo citar código. No escribo en main.";
  } else {
    text = "Como QA, no hay archivos leídos en el escaneo, así que no puedo citar código.";
  }
  if (history && history.length > 0) {
    return `${text} Sigo la conversación anterior.`;
  }
  return text;
}

function shorten(message) {
  const value = (message == null ? "" : String(message).trim()).replaceAll(/\s+/g, " ");
  return value.length <= 180 ? value : value.slice(0, 180);
}
