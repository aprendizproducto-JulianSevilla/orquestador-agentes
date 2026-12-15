/**
 * Checks project configuration without running its scripts.
 * Node engines, a test script, test files, and a CI workflow are read from disk or from the scan paths.
 * Quality penalties stay at 15, 8, and 3. The repository's npm test is never spawned.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const PENALTIES = { high: 15, medium: 8, low: 3 };

/**
 * @param {{ root?: string, paths?: string[], nodeVersion?: string }} input Local folder or scanned paths.
 * @returns {Promise<object>} Static checks. executed is always false.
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
    hasTests: paths.some((item) => isTestPath(item)),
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

function isTestPath(filePath) {
  const name = filePath.split(/[/\\]/).pop() || "";
  const lower = name.toLowerCase();
  return lower.includes(".test.") || lower.includes(".spec.") || lower.startsWith("test_") || /Test\.java$/i.test(name);
}
