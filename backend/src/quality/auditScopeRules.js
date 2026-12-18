/**
 * Constantes y reglas de exclusión de la auditoría estática.
 * Lo importa auditScope.js; la API pública sigue saliendo desde auditScope.
 */
export const SOURCE = /\.(js|jsx|py|java)$/i;
const TEST_FILE = /\.(test|spec)\./i;
export const CONFIG_DATA = /\.(json|ya?ml|ini|properties)$/i;
export const SOURCE_TREE = /(^|\/)(src|lib|app)\//i;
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

export function isCritical(name) {
  return CRITICAL.has(name) || /Service\.js$/i.test(name) || /Page\.jsx$/i.test(name);
}

export function isThinWrapper(filePath) {
  const name = filename(filePath);
  const normalized = normalize(filePath);
  return name === "routes.js" || /Model\.js$/i.test(name) || /\/api\/[^/]+\.jsx?$/i.test(normalized);
}

export function hasDirectPartner(name, paths) {
  const names = new Set(paths.map((item) => filename(item)));
  return partnerNames(name).some((partner) => names.has(partner));
}

export function isMarkdown(filePath) {
  return MARKDOWN.test(filename(filePath).toLowerCase());
}

export function isBinaryOrMedia(filePath) {
  return BINARY_MEDIA_EXT.test(filename(filePath).toLowerCase());
}

export function isDocFile(filePath) {
  const normalized = normalize(filePath);
  const name = filename(normalized).toLowerCase();
  return (
    MARKDOWN.test(name)
    || normalized.startsWith("docs/")
    || normalized.includes("/docs/")
    || normalized.includes(".cursor/rules/")
  );
}

export function lacksCommentSyntax(filePath) {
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

export function engineAllows22(value) {
  if (!value) {
    return false;
  }
  return />=\s*22(\D|$)/.test(value) || /\^22(\D|$)/.test(value) || /^22(\.|$)/.test(value.trim());
}

export function majorIs22(value) {
  const match = String(value || "").match(/^(\d+)/);
  return Boolean(match && Number(match[1]) === 22);
}

export function normalize(filePath) {
  return String(filePath || "").replaceAll("\\", "/");
}

export function filename(filePath) {
  const normalized = normalize(filePath);
  const slash = normalized.lastIndexOf("/");
  return slash < 0 ? normalized : normalized.slice(slash + 1);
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