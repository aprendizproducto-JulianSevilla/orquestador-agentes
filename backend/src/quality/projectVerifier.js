/**
 * Comprueba la configuración del proyecto sin ejecutar sus scripts.
 * Los motores Node, un script de prueba, archivos de test y un workflow de CI se leen del disco o de las rutas del escaneo.
 * Las penalizaciones de calidad se mantienen en 15, 8 y 3. Nunca se lanza npm test del repositorio.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { isTestFile } from "./auditScope.js";

const PENALTIES = { high: 15, medium: 8, low: 3 };

/**
 * @param {{ root?: string, paths?: string[], nodeVersion?: string }} input Carpeta local o rutas escaneadas.
 * @returns {Promise<object>} Comprobaciones estáticas. executed es siempre false.
 */
export async function verifyProject({ root, paths = [], nodeVersion = process.versions.node } = {}) {
  const manifest = root ? await readManifest(root) : null;
  const engines = manifest?.engines?.node || null;
  const scripts = manifest?.scripts && typeof manifest.scripts === "object" ? manifest.scripts : {};
  const testScript = typeof scripts.test === "string" ? scripts.test : "";
  return {
    executed: false,
    nodeVersion,
    engines,
    nodeDeclared: Boolean(engines),
    nodeOk: engines ? nodeSatisfies(nodeVersion, engines) : null,
    hasTestScript: testScript.length > 0,
    hasTests: paths.some((item) => isTestFile(item)),
    hasWorkflow: paths.some((item) => item.includes(".github/workflows/") && /\.ya?ml$/i.test(item)),
    penalties: PENALTIES,
  };
}

async function readManifest(root) {
  try {
    const text = await readFile(path.join(root, "package.json"), "utf8");
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function nodeSatisfies(version, range) {
  const current = version.split(".").map((part) => Number(part) || 0);
  const match = />=\s*(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(range);
  if (!match) {
    return null;
  }
  const required = [Number(match[1]), Number(match[2] || 0), Number(match[3] || 0)];
  for (let index = 0; index < 3; index += 1) {
    if (current[index] !== required[index]) {
      return current[index] > required[index];
    }
  }
  return true;
}

