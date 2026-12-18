/**
 * Decide qué archivos puede puntuar la auditoría estática.
 * Los activos binarios y multimedia omiten toda regla estática. El ratio de comentarios también omite TOML, INI, CFG y formatos sin comentarios.
 * La detección de pruebas es multilenguaje y la comparten QA y el analizador estático.
 * Los archivos grandes aplican solo bajo `src/`, `lib/` o `app/`, no pruebas ni documentación.
 * Una prueba directa solo se exige para servicios, páginas y motores de auditoría.
 * Rutas, modelos y envoltorios api quedan cubiertos por una prueba del mismo dominio.
 * La configuración expuesta es un archivo de datos, no un módulo fuente.
 */
import {
  CONFIG_DATA,
  SOURCE,
  SOURCE_TREE,
  engineAllows22,
  filename,
  hasDirectPartner,
  isBinaryOrMedia,
  isCritical,
  isDocFile,
  isEnvironmentArtifact,
  isMarkdown,
  isTestFile,
  isThinWrapper,
  lacksCommentSyntax,
  majorIs22,
  normalize,
} from "./auditScopeRules.js";

export {
  hasTestPartner,
  isEnvironmentArtifact,
  isTestFile,
} from "./auditScopeRules.js";

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True cuando la regla de archivo grande no aplica.
 */
export function skipsLargeFileRule(filePath) {
  const normalized = normalize(filePath);
  if (isBinaryOrMedia(filePath) || isEnvironmentArtifact(filePath) || isTestFile(filePath) || isMarkdown(filePath)) {
    return true;
  }
  return !SOURCE_TREE.test(normalized);
}

export function skipsSizeRule(filePath) {
  return skipsLargeFileRule(filePath);
}

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True cuando la detección de duplicados debe ignorar esta ruta.
 */
export function skipsDuplicateRule(filePath) {
  return isBinaryOrMedia(filePath) || isEnvironmentArtifact(filePath);
}

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True cuando la regla de ratio mínimo de comentarios no aplica.
 */
export function skipsCommentRule(filePath) {
  return (
    isBinaryOrMedia(filePath)
    || isEnvironmentArtifact(filePath)
    || isTestFile(filePath)
    || isDocFile(filePath)
    || lacksCommentSyntax(filePath)
  );
}

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True cuando las reglas de marcadores de tareas no aplican.
 */
export function skipsMarkerRule(filePath) {
  return (
    isBinaryOrMedia(filePath)
    || isEnvironmentArtifact(filePath)
    || isTestFile(filePath)
    || isDocFile(filePath)
    || lacksCommentSyntax(filePath)
  );
}

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @param {string[]} paths Todas las rutas del mismo escaneo.
 * @returns {boolean} True cuando a este archivo fuente aún le falta una prueba.
 */
export function sourceNeedsTest(filePath, paths) {
  const name = filename(filePath);
  if (!SOURCE.test(name) || isTestFile(filePath) || isEnvironmentArtifact(filePath)) {
    return false;
  }
  if (isThinWrapper(filePath)) {
    return false;
  }
  if (isCritical(name)) {
    return !hasDirectPartner(name, paths);
  }
  return false;
}

/**
 * @param {string} name Nombre de archivo, no un directorio.
 * @returns {boolean} True para configuración o datos cuyo nombre es un secreto.
 */
export function isExposedConfig(name) {
  const lower = name.toLowerCase();
  if (lower === ".env.example" || lower === ".env.sample" || lower === ".env.template") {
    return false;
  }
  if (SOURCE.test(lower) || /\.(tsx?|mjs|cjs)$/i.test(lower)) {
    return false;
  }
  const envOrKey = lower === ".env" || lower.startsWith(".env.") || lower.endsWith(".pem") || lower.endsWith(".key");
  if (envOrKey) {
    return true;
  }
  return CONFIG_DATA.test(lower) && /secret|credential|password/i.test(lower);
}

/**
 * Registra el motor Node y node-version de CI sin conservar el texto del archivo.
 * @param {string} filePath Ruta relativa.
 * @param {Buffer|string} bytes Bytes del archivo ya leídos para el escaneo.
 * @param {{ engines?: string, workflow?: string, nvm?: string }} evidence Nota mutable.
 */
export function noteNodeFile(filePath, bytes, evidence) {
  const normalized = normalize(filePath);
  const text = Buffer.isBuffer(bytes) ? bytes.toString("utf8") : String(bytes);
  if (/^(package\.json|backend\/package\.json|frontend\/package\.json)$/.test(normalized)) {
    try {
      const node = JSON.parse(text)?.engines?.node;
      if (node) {
        evidence.enginesList = evidence.enginesList || [];
        evidence.enginesList.push(String(node));
        evidence.engines = evidence.enginesList.find((item) => engineAllows22(item)) || String(node);
      }
    } catch {
      // Un package.json que no es JSON no declara un motor.
    }
  }
  if (normalized === ".github/workflows/ci.yml") {
    const match = text.match(/node-version:\s*["']?(\d+(?:\.\d+)*)/);
    if (match) {
      evidence.workflow = match[1];
    }
  }
  if (/^\.(nvmrc|node-version)$/.test(normalized) || /\/\.(nvmrc|node-version)$/.test(normalized)) {
    const version = text.trim().split(/\s+/)[0].replace(/^v/i, "");
    if (version) {
      evidence.nvm = version;
    }
  }
}

/**
 * @param {{ engines?: string, workflow?: string, nvm?: string }|null|undefined} evidence Pins de Node capturados.
 * @returns {boolean|null} True, false o null cuando no se declaró nada.
 */
export function node22Ok(evidence) {
  const engines = evidence?.enginesList?.length ? evidence.enginesList : evidence?.engines ? [evidence.engines] : [];
  if (engines.length === 0 && !evidence?.workflow && !evidence?.nvm) {
    return null;
  }
  if (engines.some((item) => engineAllows22(item)) || majorIs22(evidence?.workflow) || majorIs22(evidence?.nvm)) {
    return true;
  }
  return false;
}

const KIND_FROM_TITLE = {
  "Archivo demasiado grande": "LARGE_FILE",
  "Falta la prueba": "MISSING_TEST",
  "Marcador pendiente": "TODOS",
  "Pocos comentarios": "LOW_COMMENTS",
  "Configuración expuesta": "EXPOSED_CONFIG",
  "Contenido duplicado": "DUPLICATE",
};

/** Conserva un hallazgo almacenado solo cuando el alcance actual sigue aceptando esa ruta y ese kind. */
export function findingApplies(finding, paths = []) {
  const filePath = finding?.path || String(finding?.location || "").replace(/:\d+$/, "");
  const kind = finding?.kind || KIND_FROM_TITLE[finding?.title] || "";
  if (!filePath || !kind) return true;
  if (kind === "EXPOSED_CONFIG") return isExposedConfig(filename(filePath));
  if (kind === "MISSING_TEST") return sourceNeedsTest(filePath, paths);
  if (kind === "TODOS") return !skipsMarkerRule(filePath);
  if (kind === "LOW_COMMENTS") return !skipsCommentRule(filePath);
  if (kind === "LARGE_FILE") return !skipsLargeFileRule(filePath);
  if (kind === "DUPLICATE") return !skipsDuplicateRule(filePath);
  return true;
}