/**
 * Decide qué archivos puede puntuar la auditoría estática.
 * Los activos binarios y multimedia omiten toda regla estática. El ratio de comentarios también omite TOML, INI, CFG y formatos sin comentarios.
 * La detección de pruebas es multilenguaje y la comparten QA y el analizador estático.
 * Los archivos grandes aplican solo bajo `src/`, `lib/` o `app/`, no pruebas ni documentación.
 * Una prueba directa solo se exige para servicios, páginas y motores de auditoría.
 * Rutas, modelos y envoltorios api quedan cubiertos por una prueba del mismo dominio.
 * La configuración expuesta es un archivo de datos, no un módulo fuente.
 */
const SOURCE = /\.(js|jsx|py|java)$/i;
const TEST_FILE = /\.(test|spec)\./i;
const CONFIG_DATA = /\.(json|ya?ml|ini|properties)$/i;
const SOURCE_TREE = /(^|\/)(src|lib|app)\//i;
const TEST_TREE = /(^|\/)(test|tests|__tests__|spec)(\/|$)|(^|\/)src\/test\//i;
const MARKDOWN = /\.md$/i;
const YAML = /\.ya?ml$/i;
const CONFIG_NO_COMMENTS = /\.(toml|ini|cfg|conf)$/i;
const BINARY_MEDIA_EXT =
  /\.(jpe?g|png|gif|webp|ico|svg|pdf|zip|tar|gz|woff2?|ttf|eot|mp3|mp4|bin|exe|dll|so|dylib)$/i;
const SECRET_WORD = /secret|credential|password/i;
const CRITICAL = new Set(["analyzer.js", "scanner.js", "criteriaAuditor.js", "duplicatesAnalyzer.js"]);

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True para lockfiles, configuración, puntos de entrada y helpers de prueba.
 */
export function isEnvironmentArtifact(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized).toLowerCase();
  if (["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "vite-env.d.ts", "main.jsx", "main.tsx"].includes(name)) {
    return true;
  }
  if (/\.config\.(js|ts)$/i.test(name)) {
    return true;
  }
  return isUnderTestTree(normalized);
}

/**
 * @param {string} filePath Ruta relativa a la raíz escaneada.
 * @returns {boolean} True cuando la ruta es un archivo de prueba o está bajo un directorio de pruebas.
 */
export function isTestFile(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized);
  const lower = name.toLowerCase();
  if (isUnderTestTree(normalized)) {
    return true;
  }
  if (TEST_FILE.test(lower)) {
    return true;
  }
  if (lower.endsWith(".py") && (lower.startsWith("test_") || lower.endsWith("_test.py"))) {
    return true;
  }
  if (lower.endsWith("_test.go")) {
    return true;
  }
  if (/Tests?\.java$/i.test(name) || /Spec\.java$/i.test(name)) {
    return true;
  }
  if (/Tests?\.kt$/i.test(name) || /Spec\.kt$/i.test(name)) {
    return true;
  }
  if (/Tests?\.cs$/i.test(name)) {
    return true;
  }
  if (lower.endsWith("_spec.rb") || lower.endsWith("_test.rb")) {
    return true;
  }
  if (/Test\.php$/i.test(name)) {
    return true;
  }
  if (lower.endsWith("_test.rs")) {
    return true;
  }
  return false;
}

/**
 * @param {string} sourceFileName Nombre del archivo fuente, no un directorio.
 * @param {string[]} paths Todas las rutas del mismo escaneo.
 * @returns {boolean} True cuando existe un archivo de prueba pareja convencional.
 */
export function hasTestPartner(sourceFileName, paths) {
  const names = new Set(paths.map((item) => filename(item)));
  return partnerNames(sourceFileName).some((partner) => names.has(partner));
}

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
  return CONFIG_DATA.test(lower) && SECRET_WORD.test(lower);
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

function isCritical(name) {
  return CRITICAL.has(name) || /Service\.js$/i.test(name) || /Page\.jsx$/i.test(name);
}

function isThinWrapper(filePath) {
  const name = filename(filePath);
  const normalized = normalize(filePath);
  return name === "routes.js" || /Model\.js$/i.test(name) || /\/api\/[^/]+\.jsx?$/i.test(normalized);
}

function hasDirectPartner(name, paths) {
  const names = new Set(paths.map((item) => filename(item)));
  return partnerNames(name).some((partner) => names.has(partner));
}

function partnerNames(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jsx")) {
    return testScripts(name.slice(0, -4));
  }
  if (lower.endsWith(".js")) {
    return testScripts(name.slice(0, -3));
  }
  if (lower.endsWith(".java")) {
    const stem = name.slice(0, -5);
    return [`${stem}Test.java`, `${stem}Tests.java`, `${stem}Spec.java`, ...testScripts(stem)];
  }
  if (lower.endsWith(".py")) {
    const stem = name.slice(0, -3);
    return [`test_${stem}.py`, `${stem}_test.py`];
  }
  if (lower.endsWith(".go")) {
    const stem = name.slice(0, -3);
    return [`${stem}_test.go`];
  }
  if (lower.endsWith(".kt")) {
    const stem = name.slice(0, -3);
    return [`${stem}Test.kt`, `${stem}Tests.kt`, `${stem}Spec.kt`];
  }
  if (lower.endsWith(".cs")) {
    const stem = name.slice(0, -3);
    return [`${stem}Test.cs`, `${stem}Tests.cs`];
  }
  if (lower.endsWith(".rb")) {
    const stem = name.slice(0, -3);
    return [`${stem}_spec.rb`, `${stem}_test.rb`];
  }
  if (lower.endsWith(".php")) {
    const stem = name.slice(0, -4);
    return [`${stem}Test.php`];
  }
  if (lower.endsWith(".rs")) {
    const stem = name.slice(0, -3);
    return [`${stem}_test.rs`];
  }
  return [];
}

function testScripts(stem) {
  return [`${stem}.test.js`, `${stem}.spec.js`, `${stem}.test.jsx`, `${stem}.spec.jsx`];
}

function isUnderTestTree(normalizedPath) {
  return TEST_TREE.test(normalizedPath);
}

function isDocFile(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized).toLowerCase();
  return (
    MARKDOWN.test(name)
    || normalized.startsWith("docs/")
    || normalized.includes("/docs/")
    || normalized.includes(".cursor/rules/")
  );
}

function isMarkdown(filePath) {
  return MARKDOWN.test(filename(filePath).toLowerCase());
}

function isBinaryOrMedia(filePath) {
  return BINARY_MEDIA_EXT.test(filename(filePath).toLowerCase());
}

function lacksCommentSyntax(filePath) {
  const normalized = normalize(filePath);
  const name = filename(filePath).toLowerCase();
  if (name === ".env.example" || name === ".env.sample" || name === ".env.template") {
    return true;
  }
  if (YAML.test(name) || normalized.includes(".github/workflows/")) {
    return true;
  }
  if (CONFIG_NO_COMMENTS.test(name)) {
    return true;
  }
  if (/\.(json|txt)$/i.test(name)) {
    return true;
  }
  if (name.endsWith(".lock") || name === "package-lock.json" || name === "pnpm-lock.yaml" || name === "yarn.lock") {
    return true;
  }
  if (MARKDOWN.test(name)) {
    return true;
  }
  return false;
}

function engineAllows22(value) {
  if (!value) {
    return false;
  }
  return />=\s*22(\D|$)/.test(value) || /\^22(\D|$)/.test(value) || /^22(\.|$)/.test(value.trim());
}

function majorIs22(value) {
  const match = String(value || "").match(/^(\d+)/);
  return Boolean(match && Number(match[1]) === 22);
}

function normalize(filePath) {
  return String(filePath || "").replaceAll("\\", "/");
}

function filename(filePath) {
  const normalized = normalize(filePath);
  const slash = normalized.lastIndexOf("/");
  return slash < 0 ? normalized : normalized.slice(slash + 1);
}
